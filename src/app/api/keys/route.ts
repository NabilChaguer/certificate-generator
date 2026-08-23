import { handle, parseKeySpec, readBody } from "@/lib/api";
import { generateKeyPair } from "@/lib/crypto/keys";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handle(async () => {
    const body = await readBody(request);
    return generateKeyPair(parseKeySpec(body));
  });
}
