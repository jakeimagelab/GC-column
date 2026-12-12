import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { BrandMonogram } from "@/components/BrandMark";
import { isAdminPreview } from "@/lib/adminPreview";
import { findAdminAccount } from "@/lib/supabase/membership";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { logout } from "../actions";
import styles from "../admin.module.css";
import { AdminNavigation } from "../navigation";

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  if (!isAdminPreview()) {
    const client = await createSupabaseServerClient();
    if (!client) redirect("/admin/login");

    const { data, error } = await client.auth.getUser();
    if (error || !data.user) redirect("/admin/login");
    const membership = await findAdminAccount(client, data.user.id);
    if (membership.error) redirect("/admin/login?error=unavailable");
    if (!membership.account) redirect("/admin/login?error=denied");
  }

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.sidebarInner}>
          <Link href="/admin" className={styles.sidebarLogo} aria-label="GLORY 관리자 대시보드">
            <BrandMonogram className={styles.sidebarMonogram} />
            <span>GLORY</span>
          </Link>
          <AdminNavigation />
          <div className={styles.sidebarFooter}>
            <Link href="/" target="_blank" rel="noopener noreferrer">사이트 보기 ↗</Link>
            <form action={logout}><button type="submit">로그아웃</button></form>
          </div>
        </div>
      </aside>
      <main className={styles.workspace}>{children}</main>
    </div>
  );
}
