import { handle, InputError, readBody } from "@/lib/api";
import { DIGESTS, type Digest } from "@/lib/crypto/constants";
import {
  decodeBase64,
  digest,
  encodeBase64,
  randomHex,
} from "@/lib/crypto/misc";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handle(async () => {
    const body = await readBody(request);
    const input = typeof body.input === "string" ? body.input : "";

    switch (body.op) {
      case "digest": {
        if (!DIGESTS.includes(body.algorithm as Digest)) {
          throw new InputError(`Digest must be one of ${DIGESTS.join(", ")}.`);
        }
        if (!input) throw new InputError("Enter some text to hash.");
        return digest(body.algorithm as Digest, input);
      }

      case "base64-encode": {
        if (!input) throw new InputError("Enter some text to encode.");
        return { output: encodeBase64(input) };
      }

      case "base64-decode": {
        if (!input) throw new InputError("Enter some base64 to decode.");
        try {
          return { output: decodeBase64(input) };
        } catch (error) {
          throw new InputError(
            error instanceof Error ? error.message : "Could not decode that.",
          );
        }
      }

      case "random": {
        try {
          return randomHex(Number(body.count));
        } catch (error) {
          throw new InputError(
            error instanceof Error ? error.message : "Invalid byte count.",
          );
        }
      }

      default:
        throw new InputError("Unknown operation.");
    }
  });
}
