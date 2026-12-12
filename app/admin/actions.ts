"use server";

import { redirect } from "next/navigation";
import { isAdminPreview } from "@/lib/adminPreview";
import { findAdminAccount } from "@/lib/supabase/membership";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type LoginError = "credentials" | "denied" | "unavailable";

export async function login(_previous: { error: LoginError } | null, form: FormData) {
  if (isAdminPreview()) redirect("/admin");
  const rawEmail = form.get("email");
  const email = typeof rawEmail === "string" ? rawEmail.trim().slice(0, 254) : "";
  const password = form.get("password");
  const fail = (error: LoginError) => ({ error });

  const client = await createSupabaseServerClient();
  if (!client) return fail("unavailable");
  if (!email || typeof password !== "string" || !password) return fail("credentials");

  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) return fail("credentials");
  const membership = await findAdminAccount(client, data.user.id);
  if (!membership.account || membership.error) {
    await client.auth.signOut({ scope: "local" });
    return fail(membership.error ? "unavailable" : "denied");
  }

  redirect("/admin");
}

export async function logout() {
  if (isAdminPreview()) redirect("/admin/login");
  const client = await createSupabaseServerClient();
  await client?.auth.signOut({ scope: "local" });
  redirect("/admin/login");
}
