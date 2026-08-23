<#
.SYNOPSIS
    Parses a kubeconfig file that uses a service-account bearer token (no client
    certs) and tests connectivity to the Kubernetes API server.

.DESCRIPTION
    Extracts the API server URL, CA certificate, and bearer token for the
    current-context's cluster/user, then calls /version (usually anonymous) and
    /api (requires auth) to confirm the token works.

    Uses curl.exe under the hood for the actual HTTP calls, since curl.exe ships
    with Windows 10/11 and handles a custom CA cert (--cacert) reliably across
    both Windows PowerShell 5.1 and PowerShell 7+, unlike Invoke-WebRequest's
    -SslCACert which needs PS 7.4+.

.PARAMETER KubeconfigPath
    Path to the kubeconfig file.

.PARAMETER ContextName
    Optional. Use a specific context instead of the kubeconfig's current-context.

.PARAMETER SkipCertificateCheck
    Optional. Skip TLS verification (curl -k). Use only for testing.

.EXAMPLE
    .\Test-KubeConfigToken.ps1 -KubeconfigPath .\kubeconfig

.EXAMPLE
    .\Test-KubeConfigToken.ps1 -KubeconfigPath .\kubeconfig -ContextName sa-context -SkipCertificateCheck
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$KubeconfigPath,

    [string]$ContextName,

    [switch]$SkipCertificateCheck
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $KubeconfigPath)) {
    throw "Kubeconfig file not found: $KubeconfigPath"
}

if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) {
    throw "curl.exe not found on PATH. It ships with Windows 10/11 by default; install it or adjust this script to use Invoke-WebRequest."
}

$raw = Get-Content -Raw -Path $KubeconfigPath

# ---------------------------------------------------------------------------
# Minimal YAML block extraction (no external YAML module required)
# ---------------------------------------------------------------------------

function Get-YamlSection {
    param([string]$Text, [string]$Key)
    $pattern = "(?ms)^$Key:\s*\r?\n(.*?)(?=^\S|\z)"
    $m = [regex]::Match($Text, $pattern)
    if ($m.Success) { return $m.Groups[1].Value }
    return $null
}

function Get-YamlListItem {
    param([string]$SectionText, [string]$Name)
    if (-not $SectionText) { return $null }
    $entries = [regex]::Split($SectionText, "(?m)^\s*-\s*name:")
    foreach ($entry in $entries) {
        if ($entry.Trim() -eq '') { continue }
        $firstLine = ($entry -split "\r?\n")[0].Trim()
        if ($firstLine -eq $Name) { return $entry }
    }
    return $null
}

function Get-YamlScalar {
    param([string]$Text, [string]$Key)
    if (-not $Text) { return $null }
    $m = [regex]::Match($Text, "(?m)^\s*${Key}:\s*(.+?)\s*$")
    if ($m.Success) { return $m.Groups[1].Value.Trim('"''') }
    return $null
}

# --- current-context ---
$currentContext = if ($ContextName) { $ContextName } else { Get-YamlScalar -Text $raw -Key 'current-context' }
if (-not $currentContext) { throw "Could not determine current-context. Pass -ContextName explicitly." }
Write-Host "Using context: $currentContext" -ForegroundColor Cyan

# --- resolve context -> cluster/user names ---
$contextsSection = Get-YamlSection -Text $raw -Key 'contexts'
$contextItem = Get-YamlListItem -SectionText $contextsSection -Name $currentContext
if (-not $contextItem) { throw "Context '$currentContext' not found in kubeconfig." }

$clusterName = Get-YamlScalar -Text $contextItem -Key 'cluster'
$userName    = Get-YamlScalar -Text $contextItem -Key 'user'
$namespace   = Get-YamlScalar -Text $contextItem -Key 'namespace'

if (-not $clusterName) { throw "Could not resolve cluster name for context '$currentContext'." }
if (-not $userName)    { throw "Could not resolve user name for context '$currentContext'." }

Write-Host "  cluster: $clusterName" -ForegroundColor DarkCyan
Write-Host "  user:    $userName" -ForegroundColor DarkCyan
if ($namespace) { Write-Host "  namespace: $namespace" -ForegroundColor DarkCyan }

# --- resolve cluster block ---
$clustersSection = Get-YamlSection -Text $raw -Key 'clusters'
$clusterItem = Get-YamlListItem -SectionText $clustersSection -Name $clusterName
if (-not $clusterItem) { throw "Cluster '$clusterName' not found in kubeconfig." }

$server          = Get-YamlScalar -Text $clusterItem -Key 'server'
$caData          = Get-YamlScalar -Text $clusterItem -Key 'certificate-authority-data'
$caFile          = Get-YamlScalar -Text $clusterItem -Key 'certificate-authority'
$insecureSkipTLS = Get-YamlScalar -Text $clusterItem -Key 'insecure-skip-tls-verify'

if (-not $server) { throw "Could not resolve API server URL for cluster '$clusterName'." }
Write-Host "  server:  $server" -ForegroundColor DarkCyan

# --- resolve user block (token-based) ---
$usersSection = Get-YamlSection -Text $raw -Key 'users'
$userItem = Get-YamlListItem -SectionText $usersSection -Name $userName
if (-not $userItem) { throw "User '$userName' not found in kubeconfig." }

$token = Get-YamlScalar -Text $userItem -Key 'token'

if (-not $token) {
    # Service-account kubeconfigs sometimes wrap the token under a different key,
    # or the config might actually be cert-based - point the user at the right tool.
    $hasClientCert = Get-YamlScalar -Text $userItem -Key 'client-certificate-data'
    if ($hasClientCert) {
        throw "No 'token' field found, but this user has client-certificate-data. Use Test-KubeConfig.ps1 (the cert-based script) instead."
    }
    throw "No 'token' field found under user '$userName'. Check the kubeconfig's users[].user block."
}

Write-Host "  auth:    bearer token (service account)" -ForegroundColor DarkCyan

# ---------------------------------------------------------------------------
# Write CA cert to a temp working directory, if present
# ---------------------------------------------------------------------------
$workDir = Join-Path ([System.IO.Path]::GetTempPath()) ("kubetest-token-" + [guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $workDir | Out-Null

$caCertPath = $null
if ($caData) {
    $caCertPath = Join-Path $workDir 'ca.crt'
    [IO.File]::WriteAllBytes($caCertPath, [Convert]::FromBase64String($caData))
} elseif ($caFile) {
    $caCertPath = $caFile
}

# ---------------------------------------------------------------------------
# Build common curl.exe args
# ---------------------------------------------------------------------------
$curlBaseArgs = @('-sS', '-w', '\n[HTTP_STATUS:%{http_code}]')

if ($SkipCertificateCheck -or $insecureSkipTLS -eq 'true') {
    $curlBaseArgs += '-k'
} elseif ($caCertPath -and (Test-Path $caCertPath)) {
    $curlBaseArgs += @('--cacert', $caCertPath)
}

function Invoke-KubeCurl {
    param([string]$Url, [switch]$WithAuth)

    $args = $curlBaseArgs + @($Url)
    if ($WithAuth) {
        $args += @('-H', "Authorization: Bearer $token")
    }

    $output = & curl.exe @args 2>&1
    $exitCode = $LASTEXITCODE

    $statusLine = ($output | Select-String -Pattern '\[HTTP_STATUS:(\d+)\]')
    $status = if ($statusLine) { $statusLine.Matches[0].Groups[1].Value } else { $null }
    $body = ($output -join "`n") -replace '\[HTTP_STATUS:\d+\]\s*$', ''

    return [PSCustomObject]@{
        ExitCode = $exitCode
        Status   = $status
        Body     = $body.Trim()
    }
}

# ---------------------------------------------------------------------------
# Test connection
# ---------------------------------------------------------------------------
Write-Host "`nTesting connection to $server ..." -ForegroundColor Yellow

$versionResult = Invoke-KubeCurl -Url "$server/version"
if ($versionResult.ExitCode -eq 0 -and $versionResult.Status -match '^2\d\d$') {
    Write-Host "[OK] /version reachable (HTTP $($versionResult.Status))" -ForegroundColor Green
    Write-Host $versionResult.Body
} else {
    Write-Host "[FAIL] Could not reach $server/version (curl exit $($versionResult.ExitCode), HTTP $($versionResult.Status))" -ForegroundColor Red
    Write-Host $versionResult.Body -ForegroundColor Red
}

Write-Host ""
$apiResult = Invoke-KubeCurl -Url "$server/api" -WithAuth
if ($apiResult.ExitCode -eq 0 -and $apiResult.Status -match '^2\d\d$') {
    Write-Host "[OK] Authenticated request to /api succeeded (HTTP $($apiResult.Status))" -ForegroundColor Green
    Write-Host $apiResult.Body
} elseif ($apiResult.Status -eq '401' -or $apiResult.Status -eq '403') {
    Write-Host "[FAIL] Token rejected or lacks permissions (HTTP $($apiResult.Status))" -ForegroundColor Red
    Write-Host $apiResult.Body -ForegroundColor Red
} else {
    Write-Host "[FAIL] Authenticated request to $server/api failed (curl exit $($apiResult.ExitCode), HTTP $($apiResult.Status))" -ForegroundColor Red
    Write-Host $apiResult.Body -ForegroundColor Red
}

# Bonus: check what the token's ServiceAccount is actually allowed to do
Write-Host "`nNamespaces the token can list (if permitted):" -ForegroundColor Yellow
$nsResult = Invoke-KubeCurl -Url "$server/api/v1/namespaces" -WithAuth
Write-Host $nsResult.Body

if ($caCertPath -and $caData) {
    Write-Host "`nDecoded CA cert written to: $caCertPath" -ForegroundColor DarkGray
    Write-Host "Remove it when done: Remove-Item -Recurse -Force '$workDir'" -ForegroundColor DarkGray
}