import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Column } from "@/content/types";
import { koreanDate } from "@/lib/adminColumns";
import { nextColumnNumber } from "@/lib/adminColumnNumber";
import type { ColumnRow } from "@/lib/adminColumnStore";
import { isAdminPreview } from "@/lib/adminPreview";

const directory = join(tmpdir(), `glory-ai-drafts-${createHash("sha256").update(process.cwd()).digest("hex").slice(0, 16)}`);
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export async function readPreviewDraft(id: string): Promise<ColumnRow | null> {
  if (!isAdminPreview() || !uuid.test(id)) return null;
  try {
    return JSON.parse(await readFile(join(directory, `${id}.json`), "utf8")) as ColumnRow;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function listPreviewDrafts() {
  if (!isAdminPreview()) return [];
  const files = await readdir(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const rows = await Promise.all(files.filter((file) => file.endsWith(".json")).map((file) => readPreviewDraft(file.slice(0, -5))));
  return rows.filter((row) => row !== null).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function readNextPreviewColumnNumber() {
  const [{ previewColumns }, drafts] = await Promise.all([import("./adminPreviewData"), listPreviewDrafts()]);
  return nextColumnNumber([...previewColumns, ...drafts].map(({ slug }) => slug));
}

export async function createPreviewDraft(draft: Column) {
  if (!isAdminPreview()) return null;
  const id = randomUUID();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const pending = join(directory, `${id}.tmp`);
  let number = await readNextPreviewColumnNumber();
  for (let attempt = 0; attempt < 100; attempt++, number += BigInt(1)) {
    const slug = number.toString();
    const reservation = join(directory, `column-${slug}.reserved`);
    const reserved = await writeFile(reservation, id, { flag: "wx", mode: 0o600 }).then(() => true).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "EEXIST") return false;
      throw error;
    });
    if (!reserved) continue;
    try {
      const data: Column = { ...draft, slug, originalSlug: undefined, publishedAt: undefined, status: "draft", updatedAt: koreanDate() };
      const row: ColumnRow = {
        id, slug, title: data.title, status: "draft", category_slug: data.categorySlug,
        updated_at: new Date().toISOString(), published_at: null, data,
      };
      await writeFile(pending, JSON.stringify(row), { flag: "wx", mode: 0o600 });
      await rename(pending, join(directory, `${id}.json`));
      return id;
    } catch (error) {
      await Promise.all([rm(reservation, { force: true }), rm(pending, { force: true })]);
      throw error;
    }
  }
  return null;
}

export async function savePreviewDraft(id: string, version: string, draft: Column) {
  if (!isAdminPreview() || !uuid.test(id)) return null;
  const lockPath = join(directory, `${id}.lock`);
  const lock = await open(lockPath, "wx", 0o600).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "EEXIST" || error.code === "ENOENT") return null;
    throw error;
  });
  if (!lock) return null;
  const pending = join(directory, `${id}.tmp`);
  try {
    const row = await readPreviewDraft(id);
    if (!row || row.updated_at !== version) return null;
    const updatedAt = new Date(Math.max(Date.now(), Date.parse(version) + 1)).toISOString();
    const saved: ColumnRow = {
      ...row, title: draft.title, category_slug: draft.categorySlug, updated_at: updatedAt,
      data: { ...draft, status: "draft" },
    };
    await writeFile(pending, JSON.stringify(saved), { mode: 0o600 });
    await rename(pending, join(directory, `${id}.json`));
    return updatedAt;
  } finally {
    await lock.close();
    await rm(lockPath, { force: true });
  }
}
