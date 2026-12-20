import { createClient } from "@supabase/supabase-js";
import { normalizeRedirectPath } from "./redirectPaths";
import { getSupabaseConfig } from "./supabase/config";

const ttl = 5 * 60 * 1000;
const redirects = new Map<string, { path: string; expires: number }>();

async function lookupRedirect(path: string, refresh: boolean) {
  const config = getSupabaseConfig();
  if (!config) return null;
  const key = `${config.url}${path}`;
  const existing = redirects.get(key);
  const now = Date.now();
  if (!refresh && existing && existing.expires > now) return existing.path;
  redirects.delete(key);

  const client = createClient(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.from("redirects").select("to_path").eq("from_path", path)
    .abortSignal(AbortSignal.timeout(1500)).maybeSingle<{ to_path: string }>();
  if (error || !data) return null;

  // Cache matching paths, so a newly added redirect can take effect on its first request.
  if (redirects.size >= 512) redirects.delete(redirects.keys().next().value!);
  redirects.set(key, { path: data.to_path, expires: now + ttl });
  return data.to_path;
}

export async function resolveRedirect(source: string, refresh = false): Promise<string | null> {
  const visited = new Set<string>([source]);
  let path = source;
  for (let hop = 0; hop < 5; hop += 1) {
    const destination = await lookupRedirect(path, refresh);
    if (destination === null) return path === source ? null : path;
    const target = normalizeRedirectPath(destination);
    if (!target || visited.has(target)) break;
    visited.add(target);
    path = target;
  }
  // Cached aliases can temporarily form a loop when a rename is reversed.
  return refresh ? null : resolveRedirect(source, true);
}
