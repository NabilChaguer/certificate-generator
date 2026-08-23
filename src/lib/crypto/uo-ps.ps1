<#
.SYNOPSIS
    Parses a kubeconfig file (no kubectl required) and tests connectivity to the
    Kubernetes API server using the current-context's cluster/user credentials.

.DESCRIPTION
    Supports client-certificate auth, bearer-token auth, and basic username/password
    auth. Decodes any base64 cert/key/CA data to temp files, then calls the API's
    /version endpoint (unauthenticated-safe) and /api endpoint (authenticated) to
    confirm connectivity.

.PARAMETER KubeconfigPath
    Path to the kubeconfig file.

.PARAMETER ContextName
    Optional. Use a specific context instead of the kubeconfig's current-context.

.PARAMETER SkipCertificateCheck
    Optional. Skip TLS verification (equivalent to curl -k). Use only for testing.

.EXAMPLE
    .\Test-KubeConfig.ps1 -KubeconfigPath .\kubeconfig

.EXAMPLE
    .\Test-KubeConfig.ps1 -KubeconfigPath .\kubeconfig -ContextName my-other-context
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

$raw = Get-Content -Raw -Path $KubeconfigPath

# ---------------------------------------------------------------------------
# Minimal YAML block extraction (no external YAML module required).
# Kubeconfig lists (clusters/users/contexts) are structured as:
#   clusters:
#   - name: foo
#     cluster:
#       server: ...
#       certificate-authority-data: ...
# We grab the text of the top-level section, then split it into "- name:" items.
# ---------------------------------------------------------------------------

function Get-YamlSection {
    param([string]$Text, [string]$Key)
    # Matches from "^Key:" to the next top-level (non-indented) key, or EOF.
    $pattern = "(?ms)^$Key:\s*\r?\n(.*?)(?=^\S|\z)"
    $m = [regex]::Match($Text, $pattern)
    if ($m.Success) { return $m.Groups[1].Value }
    return $null
}

function Get-YamlListItem {
    param([string]$SectionText, [string]$Name)
    if (-not $SectionText) { return $null }
    # Split into entries starting at "- name:"
    $entries = [regex]::Split($SectionText, "(?m)^\s*-\s*name:")
    foreach ($entry in $entries) {
        if ($entry.Trim() -eq '') { continue }
        $firstLine = ($entry -split "\r?\n")[0].Trim()
        if ($firstLine -eq $Name) {
            return $entry
        }
    }
    return $null
}

function Get-YamlScalar {
    param([string]$Text, [string]$Key)
    if (-not $Text) { return $null }
    $m = [regex]::Match($Text, "(?m)^\s*${Key}:\s*(.+?)\s*$")
    if ($m.Success) {
        return $m.Groups[1].Value.Trim('"''')
    }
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

$server           = Get-YamlScalar -Text $clusterItem -Key 'server'
$caData           = Get-YamlScalar -Text $clusterItem -Key 'certificate-authority-data'
$caFile           = Get-YamlScalar -Text $clusterItem -Key 'certificate-authority'
$insecureSkipTLS  = Get-YamlScalar -Text $clusterItem -Key 'insecure-skip-tls-verify'

if (-not $server) { throw "Could not resolve API server URL for cluster '$clusterName'." }
Write-Host "  server:  $server" -ForegroundColor DarkCyan

# --- resolve user block ---
$usersSection = Get-YamlSection -Text $raw -Key 'users'
$userItem = Get-YamlListItem -SectionText $usersSection -Name $userName
if (-not $userItem) { throw "User '$userName' not found in kubeconfig." }

$clientCertData = Get-YamlScalar -Text $userItem -Key 'client-certificate-data'
$clientKeyData  = Get-YamlScalar -Text $userItem -Key 'client-key-data'
$token          = Get-YamlScalar -Text $userItem -Key 'token'
$username       = Get-YamlScalar -Text $userItem -Key 'username'
$password       = Get-YamlScalar -Text $userItem -Key 'password'

# ---------------------------------------------------------------------------
# Write decoded material to a temp working directory
# ---------------------------------------------------------------------------
$workDir = Join-Path ([System.IO.Path]::GetTempPath()) ("kubetest-" + [guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $workDir | Out-Null
Write-Host "Working dir: $workDir" -ForegroundColor DarkGray

$caCertPath = $null
if ($caData) {
    $caCertPath = Join-Path $workDir 'ca.crt'
    [IO.File]::WriteAllBytes($caCertPath, [Convert]::FromBase64String($caData))
} elseif ($caFile) {
    $caCertPath = $caFile
}

$clientCertPfx = $null
if ($clientCertData -and $clientKeyData) {
    $certPemPath = Join-Path $workDir 'client.crt'
    $keyPemPath  = Join-Path $workDir 'client.key'
    [IO.File]::WriteAllBytes($certPemPath, [Convert]::FromBase64String($clientCertData))
    [IO.File]::WriteAllBytes($keyPemPath,  [Convert]::FromBase64String($clientKeyData))

    # .NET's HttpClient/Invoke-WebRequest need a PFX (or an X509Certificate2 object),
    # not separate PEM cert/key files, so combine them via .NET crypto APIs.
    try {
        $cert = [System.Security.Cryptography.X509Certificates.X509Certificate2]::CreateFromPemFile($certPemPath, $keyPemPath)
        $pfxBytes = $cert.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Pfx)
        $clientCertPfx = Join-Path $workDir 'client.pfx'
        [IO.File]::WriteAllBytes($clientCertPfx, $pfxBytes)
    } catch {
        Write-Warning "Could not build a PFX from PEM cert/key (requires PowerShell 7.1+/.NET 5+): $_"
    }
}

# ---------------------------------------------------------------------------
# Build Invoke-WebRequest parameters
# ---------------------------------------------------------------------------
$irmParams = @{
    Uri     = "$server/version"
    Method  = 'GET'
    UseBasicParsing = $true
}

if ($caCertPath -and (Test-Path $caCertPath)) {
    # PowerShell 7.4+ supports -SslCACert directly; fall back gracefully otherwise.
    if (Get-Command Invoke-WebRequest | Select-Object -ExpandProperty Parameters | ForEach-Object { $_.Keys } | Where-Object { $_ -eq 'SslCACert' }) {
        $irmParams['SslCACert'] = $caCertPath
    }
}

if ($SkipCertificateCheck -or $insecureSkipTLS -eq 'true') {
    $irmParams['SkipCertificateCheck'] = $true
}

if ($clientCertPfx -and (Test-Path $clientCertPfx)) {
    $cert = Get-PfxCertificate -FilePath $clientCertPfx
    $irmParams['Certificate'] = $cert
} elseif ($token) {
    $irmParams['Headers'] = @{ Authorization = "Bearer $token" }
} elseif ($username -and $password) {
    $pair = "${username}:${password}"
    $b64  = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($pair))
    $irmParams['Headers'] = @{ Authorization = "Basic $b64" }
} else {
    Write-Warning "No client cert, token, or username/password found for user '$userName'. Will attempt anonymous request."
}

# ---------------------------------------------------------------------------
# Test connection
# ---------------------------------------------------------------------------
Write-Host "`nTesting connection to $server ..." -ForegroundColor Yellow

try {
    $versionResp = Invoke-WebRequest @irmParams
    Write-Host "[OK] /version reachable (HTTP $($versionResp.StatusCode))" -ForegroundColor Green
    Write-Host $versionResp.Content
} catch {
    Write-Host "[FAIL] Could not reach $server/version" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

# Authenticated check against the API proper
$irmParams['Uri'] = "$server/api"
try {
    $apiResp = Invoke-WebRequest @irmParams
    Write-Host "`n[OK] /api authenticated request succeeded (HTTP $($apiResp.StatusCode))" -ForegroundColor Green
    Write-Host $apiResp.Content
} catch {
    Write-Host "`n[FAIL] Authenticated request to $server/api failed" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

Write-Host "`nDecoded credential files were written to: $workDir" -ForegroundColor DarkGray
Write-Host "Remove them when you're done, e.g.: Remove-Item -Recurse -Force '$workDir'" -ForegroundColor DarkGray