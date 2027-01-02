import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { cardPhotos, isSitePhoto } from "@/lib/promo";
import { getPublicPromo } from "@/lib/promoRepo";

export const dynamic = "force-dynamic";

// The first tab's photo as a JPEG: link previews do not all read WebP.
export async function GET() {
  const tab = (await getPublicPromo())?.data.tabs[0];
  if (!tab) return new Response(null, { status: 404 });
  // The phone photo is the closer one to a link preview's shape.
  const photo = tab.layout === "card" ? cardPhotos(tab).mobile : tab.photo;
  try {
    const source = isSitePhoto(photo)
      ? await readFile(join(process.cwd(), "public/uploads/promotion", photo))
      : Buffer.from(await (await fetch(photo)).arrayBuffer());
    const image = await sharp(source).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 84 }).toBuffer();
    return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600", "X-Robots-Tag": "noindex" } });
  } catch (error) {
    console.error("Promo share image failed", error);
    return new Response(null, { status: 404 });
  }
}
