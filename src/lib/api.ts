import "server-only";

import { NextResponse } from "next/server";

import {
  EC_CURVES,
  HASHES,
  RSA_SIZES,
  type EcCurve,
  type Hash,
  type KeySpec,
  type RsaSize,
} from "./crypto/constants";
import {
  createKeyMaterial,
  importPrivateKeyPem,
  type ImportedKey,
} from "./crypto/keys";
import { parseSans, type SanEntry } from "./crypto/x509";
import { isSubjectEmpty, SUBJECT_FIELDS, type Subject } from "./crypto/subject";

/** Thrown for anything the user can fix by changing their input. */
export class InputError extends Error {}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

/**
 * Every route funnels through this so an unexpected failure surfaces as a
 * generic 500 while user-fixable problems keep their specific message.
 */
export async function handle<T>(
  work: () => Promise<T>,
): Promise<NextResponse> {
  try {
    return NextResponse.json(await work());
  } catch (error) {
    if (error instanceof InputError) return badRequest(error.message);
    console.error(error);
    const message =
      error instanceof Error ? error.message : "Something went wrong.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function str(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  return typeof value === "string" ? value : "";
}

function oneOf<T extends string>(
  body: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = body[key];
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export async function readBody(
  request: Request,
): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("not an object");
    }
    return body as Record<string, unknown>;
  } catch {
    throw new InputError("Expected a JSON object body.");
  }
}

export function parseKeySpec(body: Record<string, unknown>): KeySpec {
  const algorithm = oneOf(body, "algorithm", ["RSA", "EC"] as const, "RSA");

  if (algorithm === "RSA") {
    const size = Number(body.size);
    if (!RSA_SIZES.includes(size as RsaSize)) {
      throw new InputError(`RSA key size must be one of ${RSA_SIZES.join(", ")}.`);
    }
    return { algorithm, size: size as RsaSize };
  }

  const curve = body.curve;
  if (!EC_CURVES.includes(curve as EcCurve)) {
    throw new InputError(`EC curve must be one of ${EC_CURVES.join(", ")}.`);
  }
  return { algorithm, curve: curve as EcCurve };
}

export function parseHash(body: Record<string, unknown>): Hash {
  return oneOf(body, "hash", HASHES, "SHA-256");
}

export function parseSubject(body: Record<string, unknown>): Subject {
  const input = (body.subject ?? {}) as Record<string, unknown>;
  const subject: Subject = {};

  for (const { key } of SUBJECT_FIELDS) {
    const value = input[key];
    if (typeof value === "string" && value.trim()) subject[key] = value.trim();
  }

  if (isSubjectEmpty(subject)) {
    throw new InputError("Provide at least one subject field, such as Common Name.");
  }

  const country = subject.country;
  if (country && country.length !== 2) {
    throw new InputError("Country must be a two-letter code, for example US.");
  }

  return subject;
}

export function parseSanList(body: Record<string, unknown>): SanEntry[] {
  return parseSans(str(body, "sans"));
}

export type ResolvedKey = ImportedKey & {
  /** Only present when the key was generated for this request. */
  privateKeyPem?: string;
  publicKeyPem?: string;
};

/**
 * Certificates and CSRs both either mint a fresh key or sign with one the user
 * pasted in. Generated keys are echoed back, since otherwise the user would be
 * left holding a certificate with no way to use it.
 */
export async function resolveKey(
  body: Record<string, unknown>,
): Promise<ResolvedKey> {
  const hash = parseHash(body);

  if (body.keySource === "existing") {
    const pem = str(body, "privateKeyPem").trim();
    if (!pem) throw new InputError("Paste a private key, or generate a new one.");
    try {
      return await importPrivateKeyPem(pem, hash);
    } catch (error) {
      throw new InputError(
        error instanceof Error ? error.message : "Could not read that private key.",
      );
    }
  }

  return createKeyMaterial(parseKeySpec(body), hash);
}
