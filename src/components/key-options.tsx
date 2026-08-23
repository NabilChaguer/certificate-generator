"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  EC_CURVES,
  HASHES,
  RSA_SIZES,
  type EcCurve,
  type Hash,
  type RsaSize,
} from "@/lib/crypto/constants";

export type KeyFormState = {
  keySource: "generate" | "existing";
  algorithm: "RSA" | "EC";
  size: RsaSize;
  curve: EcCurve;
  hash: Hash;
  privateKeyPem: string;
};

export const DEFAULT_KEY_FORM: KeyFormState = {
  keySource: "generate",
  algorithm: "RSA",
  size: 2048,
  curve: "P-256",
  hash: "SHA-256",
  privateKeyPem: "",
};

/** Strips the fields the server ignores for the chosen source. */
export function keyRequestBody(form: KeyFormState) {
  return form.keySource === "existing"
    ? {
        keySource: "existing",
        hash: form.hash,
        privateKeyPem: form.privateKeyPem,
      }
    : {
        keySource: "generate",
        hash: form.hash,
        algorithm: form.algorithm,
        ...(form.algorithm === "RSA" ? { size: form.size } : { curve: form.curve }),
      };
}

export function AlgorithmFields({
  value,
  onChange,
  disabled,
}: {
  value: KeyFormState;
  onChange: (next: KeyFormState) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="algorithm">Algorithm</Label>
        <Select
          value={value.algorithm}
          disabled={disabled}
          onValueChange={(algorithm) =>
            onChange({ ...value, algorithm: algorithm as "RSA" | "EC" })
          }
        >
          <SelectTrigger id="algorithm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="RSA">RSA</SelectItem>
            <SelectItem value="EC">EC (elliptic curve)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {value.algorithm === "RSA" ? (
        <div className="space-y-2">
          <Label htmlFor="size">Key size</Label>
          <Select
            value={String(value.size)}
            disabled={disabled}
            onValueChange={(size) =>
              onChange({ ...value, size: Number(size) as RsaSize })
            }
          >
            <SelectTrigger id="size" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RSA_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size} bits
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="curve">Curve</Label>
          <Select
            value={value.curve}
            disabled={disabled}
            onValueChange={(curve) =>
              onChange({ ...value, curve: curve as EcCurve })
            }
          >
            <SelectTrigger id="curve" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EC_CURVES.map((curve) => (
                <SelectItem key={curve} value={curve}>
                  {curve}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
}

/**
 * The full key picker used by the certificate and CSR forms: mint a new key,
 * or sign with one the user already has.
 */
export function KeyOptions({
  value,
  onChange,
  disabled,
}: {
  value: KeyFormState;
  onChange: (next: KeyFormState) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-4">
      <Tabs
        value={value.keySource}
        onValueChange={(keySource) =>
          onChange({ ...value, keySource: keySource as KeyFormState["keySource"] })
        }
      >
        <TabsList>
          <TabsTrigger value="generate" disabled={disabled}>
            Generate a new key
          </TabsTrigger>
          <TabsTrigger value="existing" disabled={disabled}>
            Use my own key
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {value.keySource === "generate" ? (
        <AlgorithmFields value={value} onChange={onChange} disabled={disabled} />
      ) : (
        <div className="space-y-2">
          <Label htmlFor="privateKeyPem">Private key (PEM)</Label>
          <Textarea
            id="privateKeyPem"
            rows={6}
            spellCheck={false}
            disabled={disabled}
            className="font-mono text-xs"
            placeholder={"-----BEGIN PRIVATE KEY-----\n..."}
            value={value.privateKeyPem}
            onChange={(event) =>
              onChange({ ...value, privateKeyPem: event.target.value })
            }
          />
          <p className="text-muted-foreground text-xs">
            Unencrypted RSA or EC keys only. The algorithm is read from the key
            itself.
          </p>
        </div>
      )}

      <div className="space-y-2 sm:max-w-[calc(50%-0.5rem)]">
        <Label htmlFor="hash">Signature hash</Label>
        <Select
          value={value.hash}
          disabled={disabled}
          onValueChange={(hash) => onChange({ ...value, hash: hash as Hash })}
        >
          <SelectTrigger id="hash" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {HASHES.map((hash) => (
              <SelectItem key={hash} value={hash}>
                {hash}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
