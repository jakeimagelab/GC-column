"use client";

import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

// Video files bypass server actions (Vercel's 4.5MB request body limit) and
// upload directly from the browser to the column-videos storage bucket,
// guarded by the same is_admin() RLS policy as column-images.
const YOUTUBE_SHORT = /^https:\/\/(?:www\.)?(?:youtube\.com\/shorts\/|youtu\.be\/)[\w-]+/;

export function isYoutubeShortsUrl(value: string) {
  return YOUTUBE_SHORT.test(value.trim());
}

export async function uploadColumnVideoAsset(columnId: string, file: File) {
  const client = createSupabaseBrowserClient();
  if (!client) throw new Error("Supabase가 연결되지 않았습니다.");
  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");
  if (!isVideo && !isImage) throw new Error("영상 또는 이미지 파일만 올릴 수 있습니다.");
  if (isVideo && file.size > 200 * 1024 * 1024) throw new Error("영상 용량은 200MB 이하만 가능합니다.");
  if (isImage && file.size > 8 * 1024 * 1024) throw new Error("이미지 용량은 8MB 이하만 가능합니다.");

  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || (isVideo ? "mp4" : "jpg");
  const path = `articles/${columnId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await client.storage.from("column-videos").upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw new Error(`업로드 실패: ${error.message}`);
  return client.storage.from("column-videos").getPublicUrl(path).data.publicUrl;
}
