"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  DEFAULT_KEY_FORM,
  KeyOptions,
  keyRequestBody,
  type KeyFormState,
} from "@/components/key-options";
import { ResultBlock } from "@/components/result-block";
import { SubjectForm } from "@/components/subject-form";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { messageFor, postJson } from "@/lib/client";
import type { Subject } from "@/lib/crypto/subject";

type CertificateResult = {
  certificatePem: string;
  privateKeyPem?: string;
  publicKeyPem?: string;
};

export function CertificatePanel() {
  const [key, setKey] = useState<KeyFormState>(DEFAULT_KEY_FORM);
  const [subject, setSubject] = useState<Subject>({ commonName: "example.com" });
  const [sans, setSans] = useState("");
  const [validityDays, setValidityDays] = useState("365");
  const [isCa, setIsCa] = useState(false);
  const [result, setResult] = useState<CertificateResult | null>(null);
  const [pending, setPending] = useState(false);

  async function generate() {
    setPending(true);
    try {
      setResult(
        await postJson<CertificateResult>("/api/certificate", {
          ...keyRequestBody(key),
          subject,
          sans,
          validityDays: Number(validityDays),
          isCa,
        }),
      );
    } catch (error) {
      toast.error("Certificate generation failed", {
        description: messageFor(error),
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Self-signed certificate</CardTitle>
        <CardDescription>
          Issues an X.509 certificate signed by its own key.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <KeyOptions value={key} onChange={setKey} disabled={pending} />

        <Separator />

        <SubjectForm value={subject} onChange={setSubject} disabled={pending} />

        <div className="space-y-2">
          <Label htmlFor="sans">Subject alternative names</Label>
          <Textarea
            id="sans"
            rows={3}
            spellCheck={false}
            disabled={pending}
            className="font-mono text-xs"
            placeholder={"example.com\nwww.example.com\n127.0.0.1"}
            value={sans}
            onChange={(event) => setSans(event.target.value)}
          />
          <p className="text-muted-foreground text-xs">
            One per line or comma separated. IPs, emails and URLs are detected
            automatically.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="validityDays">Valid for (days)</Label>
            <Input
              id="validityDays"
              inputMode="numeric"
              disabled={pending}
              value={validityDays}
              onChange={(event) => setValidityDays(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="isCa">Certificate type</Label>
            <label className="flex h-9 items-center gap-2 text-sm">
              <input
                id="isCa"
                type="checkbox"
                className="accent-primary size-4"
                checked={isCa}
                disabled={pending}
                onChange={(event) => setIsCa(event.target.checked)}
              />
              Mark as a CA certificate
            </label>
          </div>
        </div>

        <Button onClick={generate} disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Generate certificate
        </Button>

        {result && (
          <div className="space-y-6">
            <ResultBlock
              title="Certificate"
              value={result.certificatePem}
              filename="certificate.crt"
            />
            {result.privateKeyPem && (
              <ResultBlock
                title="Private key"
                value={result.privateKeyPem}
                filename="private-key.pem"
              />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
