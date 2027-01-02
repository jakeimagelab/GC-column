import "server-only";

import sharp from "sharp";

type Limits = { maxBytes?: number; maxEdge?: number };

export async function prepareAdminWebp(form: FormData, field: string, { maxBytes = 1.7 * 1024 * 1024, maxEdge = 1600 }: Limits = {}) {
  const file = form.get(field);
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > maxBytes || !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
    throw new Error("Invalid image");
  }
  return sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 48_000_000 })
    .rotate().resize({ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 86 }).toBuffer();
}
