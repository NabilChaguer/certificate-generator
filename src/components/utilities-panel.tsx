"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { ResultBlock } from "@/components/result-block";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  DIGEST_LABELS,
  DIGESTS,
  MAX_RANDOM_BYTES,
  type Digest,
} from "@/lib/crypto/constants";
import { messageFor, postJson } from "@/lib/client";

type HexAndBase64 = { hex: string; base64: string };

function useAction<T>(label: string) {
  const [result, setResult] = useState<T | null>(null);
  const [pending, setPending] = useState(false);

  async function run(body: unknown) {
    setPending(true);
    try {
      setResult(await postJson<T>("/api/utils", body));
    } catch (error) {
      toast.error(label, { description: messageFor(error) });
    } finally {
      setPending(false);
    }
  }

  return { result, pending, run };
}

function DigestCard() {
  const [algorithm, setAlgorithm] = useState<Digest>("sha256");
  const [input, setInput] = useState("");
  const { result, pending, run } = useAction<HexAndBase64>("Hashing failed");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Message digest</CardTitle>
        <CardDescription>Hashes text with the algorithm you pick.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="digest-algorithm">Algorithm</Label>
          <Select
            value={algorithm}
            disabled={pending}
            onValueChange={(next) => setAlgorithm(next as Digest)}
          >
            <SelectTrigger id="digest-algorithm" className="w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DIGESTS.map((option) => (
                <SelectItem key={option} value={option}>
                  {DIGEST_LABELS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="digest-input">Text</Label>
          <Textarea
            id="digest-input"
            rows={4}
            disabled={pending}
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
        </div>

        <Button
          disabled={pending}
          onClick={() => run({ op: "digest", algorithm, input })}
        >
          {pending && <Loader2 className="animate-spin" />}
          Hash
        </Button>

        {result && (
          <div className="space-y-4">
            <ResultBlock title="Hex" value={result.hex} filename="digest.txt" wrap />
            <ResultBlock
              title="Base64"
              value={result.base64}
              filename="digest-base64.txt"
              wrap
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Base64Card() {
  const [input, setInput] = useState("");
  const { result, pending, run } = useAction<{ output: string }>(
    "Base64 conversion failed",
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Base64</CardTitle>
        <CardDescription>Encode or decode UTF-8 text.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="base64-input">Input</Label>
          <Textarea
            id="base64-input"
            rows={4}
            spellCheck={false}
            disabled={pending}
            className="font-mono text-xs"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
        </div>

        <div className="flex gap-2">
          <Button
            disabled={pending}
            onClick={() => run({ op: "base64-encode", input })}
          >
            Encode
          </Button>
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => run({ op: "base64-decode", input })}
          >
            Decode
          </Button>
        </div>

        {result && (
          <ResultBlock
            title="Output"
            value={result.output}
            filename="base64.txt"
            wrap
          />
        )}
      </CardContent>
    </Card>
  );
}

function RandomCard() {
  const [count, setCount] = useState("32");
  const { result, pending, run } = useAction<HexAndBase64>(
    "Could not generate random bytes",
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Random bytes</CardTitle>
        <CardDescription>
          Cryptographically secure bytes, up to {MAX_RANDOM_BYTES} at a time.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="random-count">Number of bytes</Label>
          <Input
            id="random-count"
            inputMode="numeric"
            className="w-full sm:w-64"
            disabled={pending}
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
        </div>

        <Button
          disabled={pending}
          onClick={() => run({ op: "random", count: Number(count) })}
        >
          {pending && <Loader2 className="animate-spin" />}
          Generate
        </Button>

        {result && (
          <div className="space-y-4">
            <ResultBlock title="Hex" value={result.hex} filename="random.txt" wrap />
            <ResultBlock
              title="Base64"
              value={result.base64}
              filename="random-base64.txt"
              wrap
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function UtilitiesPanel() {
  return (
    <div className="space-y-6">
      <DigestCard />
      <Base64Card />
      <RandomCard />
    </div>
  );
}
