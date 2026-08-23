import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { DIGESTS, MAX_RANDOM_BYTES, type Digest } from "./constants";

export type DigestResult = { hex: string; base64: string };

export function digest(algorithm: Digest, input: string): DigestResult {
  const hash = createHash(algorithm).update(input, "utf8");
  return {
    hex: hash.copy().digest("hex"),
    base64: hash.digest("base64"),
  };
}

export function encodeBase64(input: string): string {
  return Buffer.from(input, "utf8").toString("base64");
}

/**
 * Base64 is decoded strictly: Node silently drops invalid characters, so we
 * re-encode and compare rather than handing back quietly corrupted output.
 */
export function decodeBase64(input: string): string {
  const trimmed = input.trim().replace(/\s+/g, "");
  const buffer = Buffer.from(trimmed, "base64");

  if (buffer.toString("base64").replace(/=+$/, "") !== trimmed.replace(/=+$/, "")) {
    throw new Error("That is not valid base64.");
  }

  return buffer.toString("utf8");
}

export function randomHex(count: number): DigestResult {
  if (!Number.isInteger(count) || count < 1 || count > MAX_RANDOM_BYTES) {
    throw new Error(`Byte count must be between 1 and ${MAX_RANDOM_BYTES}.`);
  }
  const bytes = randomBytes(count);
  return { hex: bytes.toString("hex"), base64: bytes.toString("base64") };
}
