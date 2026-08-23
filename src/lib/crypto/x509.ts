import "server-only";
// @peculiar/x509 v2 wires itself up with tsyringe, which needs this polyfill
// loaded before the library is evaluated.
import "reflect-metadata";

import { randomBytes, webcrypto } from "node:crypto";
import * as x509 from "@peculiar/x509";

import type { ImportedKey } from "./keys";
import { toJsonName, type Subject } from "./subject";

x509.cryptoProvider.set(webcrypto as unknown as Crypto);

export type SanEntry = { kind: "dns" | "ip" | "email" | "url"; value: string };

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * Sorts a free-text SAN into the right GeneralName slot the way `openssl`'s
 * `subjectAltName=DNS:...,IP:...` syntax would, but inferred rather than typed.
 */
export function classifySan(raw: string): SanEntry | null {
  const value = raw.trim();
  if (!value) return null;
  if (IPV4.test(value) || (value.includes(":") && /^[0-9a-f:]+$/i.test(value)))
    return { kind: "ip", value };
  if (value.includes("@")) return { kind: "email", value };
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return { kind: "url", value };
  return { kind: "dns", value };
}

export function parseSans(input: string): SanEntry[] {
  return input
    .split(/[\n,]/)
    .map(classifySan)
    .filter((entry): entry is SanEntry => entry !== null);
}

function sanExtension(sans: SanEntry[]): x509.Extension | null {
  if (sans.length === 0) return null;

  return new x509.SubjectAlternativeNameExtension(
    sans.map(({ kind, value }) => ({ type: kind, value })),
    false,
  );
}

export type CertificateOptions = {
  subject: Subject;
  sans: SanEntry[];
  validityDays: number;
  isCa: boolean;
};

/**
 * Builds a self-signed certificate. Notably `notBefore` is backdated slightly
 * so a freshly issued cert is not rejected by a verifier whose clock is a few
 * seconds behind ours.
 */
export async function createSelfSignedCertificate(
  key: ImportedKey,
  options: CertificateOptions,
): Promise<string> {
  const notBefore = new Date(Date.now() - 5 * 60 * 1000);
  const notAfter = new Date(
    notBefore.getTime() + options.validityDays * 24 * 60 * 60 * 1000,
  );

  const keyUsage = options.isCa
    ? x509.KeyUsageFlags.keyCertSign | x509.KeyUsageFlags.cRLSign
    : x509.KeyUsageFlags.digitalSignature | x509.KeyUsageFlags.keyEncipherment;

  const extensions: x509.Extension[] = [
    new x509.BasicConstraintsExtension(options.isCa, undefined, true),
    new x509.KeyUsagesExtension(keyUsage, true),
    await x509.SubjectKeyIdentifierExtension.create(key.keys.publicKey),
    await x509.AuthorityKeyIdentifierExtension.create(key.keys.publicKey),
  ];

  if (!options.isCa) {
    extensions.push(
      new x509.ExtendedKeyUsageExtension(
        [x509.ExtendedKeyUsage.serverAuth, x509.ExtendedKeyUsage.clientAuth],
        false,
      ),
    );
  }

  const san = sanExtension(options.sans);
  if (san) extensions.push(san);

  const name = new x509.Name(toJsonName(options.subject));

  const certificate = await x509.X509CertificateGenerator.createSelfSigned({
    serialNumber: randomBytes(16).toString("hex"),
    name,
    notBefore,
    notAfter,
    signingAlgorithm: key.signingAlgorithm,
    keys: key.keys,
    extensions,
  });

  return certificate.toString("pem");
}

export async function createCertificateRequest(
  key: ImportedKey,
  subject: Subject,
  sans: SanEntry[],
): Promise<string> {
  const extensions: x509.Extension[] = [];
  const san = sanExtension(sans);
  if (san) extensions.push(san);

  const csr = await x509.Pkcs10CertificateRequestGenerator.create({
    name: new x509.Name(toJsonName(subject)),
    keys: key.keys,
    signingAlgorithm: key.signingAlgorithm,
    extensions,
  });

  return csr.toString("pem");
}
