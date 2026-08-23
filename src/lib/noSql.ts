import fs from "fs/promises";
import path from "path";

const DB_PATH = path.join(process.cwd(), "data", "nosql.json");

async function ensureFile() {
  try {
    await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
    await fs.access(DB_PATH);
  } catch {
    await fs.writeFile(DB_PATH, JSON.stringify([]));
  }
}

export type NoSqlCertificate = {
  id: string;
  commonName: string;
  issuer?: string;
  validFrom?: string;
  validTo?: string;
  algorithm?: string;
  createdAt?: string;
};

export async function addNoSqlCertificate(rec: NoSqlCertificate) {
  await ensureFile();
  const raw = await fs.readFile(DB_PATH, "utf8");
  const arr: NoSqlCertificate[] = JSON.parse(raw || "[]");
  arr.push(rec);
  await fs.writeFile(DB_PATH, JSON.stringify(arr, null, 2));
}

export async function listNoSqlCertificates(): Promise<NoSqlCertificate[]> {
  await ensureFile();
  const raw = await fs.readFile(DB_PATH, "utf8");
  return JSON.parse(raw || "[]");
}

export default { addNoSqlCertificate, listNoSqlCertificates };
