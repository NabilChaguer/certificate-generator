/**
 * Shared between the server crypto modules and the client forms, so this file
 * must stay free of any `server-only` imports.
 */

export const RSA_SIZES = [2048, 3072, 4096] as const;
export const EC_CURVES = ["P-256", "P-384", "P-521"] as const;
export const HASHES = ["SHA-256", "SHA-384", "SHA-512"] as const;

export type RsaSize = (typeof RSA_SIZES)[number];
export type EcCurve = (typeof EC_CURVES)[number];
export type Hash = (typeof HASHES)[number];

export type KeySpec =
  | { algorithm: "RSA"; size: RsaSize }
  | { algorithm: "EC"; curve: EcCurve };

export const DIGESTS = ["sha256", "sha384", "sha512", "sha1", "md5"] as const;
export type Digest = (typeof DIGESTS)[number];

export const DIGEST_LABELS: Record<Digest, string> = {
  sha256: "SHA-256",
  sha384: "SHA-384",
  sha512: "SHA-512",
  sha1: "SHA-1 (legacy)",
  md5: "MD5 (legacy)",
};

export const MAX_RANDOM_BYTES = 1024;
