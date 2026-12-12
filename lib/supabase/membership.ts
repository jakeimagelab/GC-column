import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export async function findAdminAccount(client: SupabaseClient, userId: string) {
  const { data, error } = await client.from("admin_users")
    .select("user_id, name, role")
    .eq("user_id", userId)
    .maybeSingle<{ user_id: string; name: string; role: "director" | "agency" }>();
  return { account: data, error };
}
