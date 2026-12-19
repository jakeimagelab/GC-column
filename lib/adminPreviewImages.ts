import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isAdminPreview } from "./adminPreview";

const directory = join(tmpdir(), `glory-preview-images-${createHash("sha256").update(process.cwd()).digest("hex").slice(0, 16)}`);
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export async function writePreviewColumnImage(id: string, bytes: Buffer) {
  if (!isAdminPreview() || !uuid.test(id)) throw new Error("Preview image access denied");
  const file = `${randomUUID()}.webp`;
  const folder = join(directory, id);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await writeFile(join(folder, file), bytes, { mode: 0o600 });
  return `/api/admin/column-preview/${id}/${file}`;
}

export async function readPreviewColumnImage(id: string, file: string) {
  if (!isAdminPreview() || !uuid.test(id) || !file.endsWith(".webp") || !uuid.test(file.slice(0, -5))) return null;
  return readFile(join(directory, id, file)).catch(() => null);
}
