import "server-only";

import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  webcrypto,
} from "node:crypto";

import type { EcCurve, Hash, KeySpec, RsaSize } from "./constants";

export type KeyPairPem = {
  privateKeyPem: string;
  publicKeyPem: string;
};

/** Node's name for a curve differs from the WebCrypto/JOSE name. */
const NODE_CURVE: Record<EcCurve, string> = {
  "P-256": "prime256v1",
  "P-384": "secp384r1",
  "P-521": "secp521r1",
};

/**
 * Generates a key pair with Node's native crypto, which is dramatically faster
 * than a userland implementation for large RSA moduli.
 */
export function generateKeyPair(spec: KeySpec): KeyPairPem {
  const publicKeyEncoding = { type: "spki", format: "pem" } as const;
  const privateKeyEncoding = { type: "pkcs8", format: "pem" } as const;

  const { privateKey, publicKey } =
    spec.algorithm === "RSA"
      ? generateKeyPairSync("rsa", {
          modulusLength: spec.size,
          publicKeyEncoding,
          privateKeyEncoding,
        })
      : generateKeyPairSync("ec", {
          namedCurve: NODE_CURVE[spec.curve],
          publicKeyEncoding,
          privateKeyEncoding,
        });

  return { privateKeyPem: privateKey, publicKeyPem: publicKey };
}

/** A private key plus everything the X.509 layer needs to sign with it. */
export type ImportedKey = {
  spec: KeySpec;
  keys: webcrypto.CryptoKeyPair;
  signingAlgorithm: webcrypto.RsaHashedKeyGenParams | webcrypto.EcKeyGenParams;
};

function signingAlgorithmFor(
  spec: KeySpec,
  hash: Hash,
): webcrypto.RsaHashedKeyGenParams | webcrypto.EcKeyGenParams {
  return spec.algorithm === "RSA"
    ? {
        name: "RSASSA-PKCS1-v1_5",
        hash,
        modulusLength: spec.size,
        publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
      }
    : { name: "ECDSA", hash, namedCurve: spec.curve };
}

/**
 * Reads a PKCS#8 (or PKCS#1 / SEC1, which Node normalises for us) PEM private
 * key and re-imports it into WebCrypto, deriving the matching public key. The
 * algorithm is detected from the key itself rather than trusted from the
 * caller, so a mismatched selection in the UI cannot produce a broken cert.
 */
export async function importPrivateKeyPem(
  pem: string,
  hash: Hash,
): Promise<ImportedKey> {
  let nodePrivateKey;
  try {
    nodePrivateKey = createPrivateKey(pem);
  } catch {
    throw new Error(
      "Could not parse that private key. Expected an unencrypted PEM block.",
    );
  }

  const spec = specFromNodeKey(nodePrivateKey);
  const signingAlgorithm = signingAlgorithmFor(spec, hash);

  const nodePublicKey = createPublicKey(nodePrivateKey);
  const pkcs8 = nodePrivateKey.export({ type: "pkcs8", format: "der" });
  const spki = nodePublicKey.export({ type: "spki", format: "der" });

  const [privateKey, publicKey] = await Promise.all([
    webcrypto.subtle.importKey("pkcs8", pkcs8, signingAlgorithm, true, [
      "sign",
    ]),
    webcrypto.subtle.importKey("spki", spki, signingAlgorithm, true, [
      "verify",
    ]),
  ]);

  return { spec, keys: { privateKey, publicKey }, signingAlgorithm };
}

function specFromNodeKey(key: ReturnType<typeof createPrivateKey>): KeySpec {
  const details = key.asymmetricKeyDetails;

  if (key.asymmetricKeyType === "rsa") {
    return { algorithm: "RSA", size: (details?.modulusLength ?? 2048) as RsaSize };
  }

  if (key.asymmetricKeyType === "ec") {
    const curve = Object.entries(NODE_CURVE).find(
      ([, nodeName]) => nodeName === details?.namedCurve,
    )?.[0] as EcCurve | undefined;

    if (!curve) {
      throw new Error(
        `Unsupported EC curve: ${details?.namedCurve}. Use P-256, P-384 or P-521.`,
      );
    }
    return { algorithm: "EC", curve };
  }

  throw new Error(
    `Unsupported key type: ${key.asymmetricKeyType ?? "unknown"}. Use an RSA or EC key.`,
  );
}

/** Generates a fresh key pair and returns it in both PEM and WebCrypto form. */
export async function createKeyMaterial(
  spec: KeySpec,
  hash: Hash,
): Promise<ImportedKey & KeyPairPem> {
  const pems = generateKeyPair(spec);
  const imported = await importPrivateKeyPem(pems.privateKeyPem, hash);
  return { ...imported, ...pems };
}
