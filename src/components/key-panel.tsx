"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { AlgorithmFields, DEFAULT_KEY_FORM, type KeyFormState } from "@/components/key-options";
import { ResultBlock } from "@/components/result-block";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { messageFor, postJson } from "@/lib/client";

type KeyPair = { privateKeyPem: string; publicKeyPem: string };

export function KeyPanel() {
  const [form, setForm] = useState<KeyFormState>(DEFAULT_KEY_FORM);
  const [result, setResult] = useState<KeyPair | null>(null);
  const [pending, setPending] = useState(false);

  async function generate() {
    setPending(true);
    try {
      const body =
        form.algorithm === "RSA"
          ? { algorithm: "RSA", size: form.size }
          : { algorithm: "EC", curve: form.curve };
      setResult(await postJson<KeyPair>("/api/keys", body));
    } catch (error) {
      toast.error("Key generation failed", { description: messageFor(error) });
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Private and public key</CardTitle>
        <CardDescription>
          Generates an RSA or EC key pair and returns both halves as PEM.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <AlgorithmFields value={form} onChange={setForm} disabled={pending} />

        <Button onClick={generate} disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Generate key pair
        </Button>

        {result && (
          <div className="space-y-6">
            <ResultBlock
              title="Private key"
              value={result.privateKeyPem}
              filename="private-key.pem"
            />
            <ResultBlock
              title="Public key"
              value={result.publicKeyPem}
              filename="public-key.pem"
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
