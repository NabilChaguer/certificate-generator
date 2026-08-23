import {
  handle,
  InputError,
  parseSanList,
  parseSubject,
  readBody,
  resolveKey,
} from "@/lib/api";
import { createSelfSignedCertificate } from "@/lib/crypto/x509";
import prisma from "@/lib/db";
import { addNoSqlCertificate } from "@/lib/noSql";

export const runtime = "nodejs";

const MAX_VALIDITY_DAYS = 7300; // ~20 years, matching openssl's practical ceiling

export async function POST(request: Request) {
  return handle(async () => {
    const body = await readBody(request);

    const validityDays = Number(body.validityDays);
    if (
      !Number.isInteger(validityDays) ||
      validityDays < 1 ||
      validityDays > MAX_VALIDITY_DAYS
    ) {
      throw new InputError(
        `Validity must be a whole number of days between 1 and ${MAX_VALIDITY_DAYS}.`,
      );
    }

    const subject = parseSubject(body);
    const sans = parseSanList(body);
    const key = await resolveKey(body);

    const certificatePem = await createSelfSignedCertificate(key, {
      subject,
      sans,
      validityDays,
      isCa: body.isCa === true,
    });

    // Persist a minimal certificate record (SQL)
    try {
      await prisma.certificate.create({
        data: {
          commonName: subject.commonName ?? "",
          issuer: "self",
          validFrom: new Date(),
          validTo: new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000),
          algorithm: (body.algorithm as string) ?? "",
          serialNumber: undefined,
        },
      });
    } catch (e) {
      console.error("Failed to save certificate record (SQL):", e);
    }

    // Also persist a minimal NoSQL record (file-based) to demonstrate NoSQL component
    try {
      await addNoSqlCertificate({
        id: String(Date.now()),
        commonName: subject.commonName ?? "",
        issuer: "self",
        validFrom: new Date().toISOString(),
        validTo: new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000).toISOString(),
        algorithm: (body.algorithm as string) ?? "",
        createdAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error("Failed to save certificate record (NoSQL):", e);
    }

    return {
      certificatePem,
      privateKeyPem: key.privateKeyPem,
      publicKeyPem: key.publicKeyPem,
    };
  });
}
