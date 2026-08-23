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
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { messageFor, postJson } from "@/lib/client";
import type { Subject } from "@/lib/crypto/subject";

type CsrResult = {
  csrPem: string;
  privateKeyPem?: string;
  publicKeyPem?: string;
};

export function CsrPanel() {
  const [key, setKey] = useState<KeyFormState>(DEFAULT_KEY_FORM);
  const [subject, setSubject] = useState<Subject>({ commonName: "example.com" });
  const [sans, setSans] = useState("");
  const [result, setResult] = useState<CsrResult | null>(null);
  const [pending, setPending] = useState(false);

  async function generate() {
    setPending(true);
    try {
      setResult(
        await postJson<CsrResult>("/api/csr", {
          ...keyRequestBody(key),
          subject,
          sans,
        }),
      );
    } catch (error) {
      toast.error("CSR generation failed", { description: messageFor(error) });
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Certificate signing request</CardTitle>
        <CardDescription>
          Builds a PKCS#10 request to hand to a certificate authority.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <KeyOptions value={key} onChange={setKey} disabled={pending} />

        <Separator />

        <SubjectForm value={subject} onChange={setSubject} disabled={pending} />

        <div className="space-y-2">
          <Label htmlFor="csr-sans">Subject alternative names</Label>
          <Textarea
            id="csr-sans"
            rows={3}
            spellCheck={false}
            disabled={pending}
            className="font-mono text-xs"
            placeholder={"example.com\nwww.example.com"}
            value={sans}
            onChange={(event) => setSans(event.target.value)}
          />
        </div>

        <Button onClick={generate} disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Generate CSR
        </Button>

        {result && (
          <div className="space-y-6">
            <ResultBlock
              title="Certificate signing request"
              value={result.csrPem}
              filename="request.csr"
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
