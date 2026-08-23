import {
  handle,
  parseSanList,
  parseSubject,
  readBody,
  resolveKey,
} from "@/lib/api";
import { createCertificateRequest } from "@/lib/crypto/x509";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handle(async () => {
    const body = await readBody(request);

    const subject = parseSubject(body);
    const sans = parseSanList(body);
    const key = await resolveKey(body);

    const csrPem = await createCertificateRequest(key, subject, sans);

    return {
      csrPem,
      privateKeyPem: key.privateKeyPem,
      publicKeyPem: key.publicKeyPem,
    };
  });
}
