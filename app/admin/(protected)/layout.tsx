import Link from "next/link";
import type { ReactNode } from "react";
import { requireAdminPage } from "@/lib/adminColumnStore";
import { logout } from "../actions";
import styles from "../admin.module.css";
import { AdminNavigation } from "../navigation";

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  await requireAdminPage();

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link href="/admin" className={styles.brand} aria-label="GLORY 관리자 대시보드">GLORY</Link>
          <AdminNavigation />
          <span className={styles.topSpacer} aria-hidden="true" />
          <Link className={styles.topLink} href="/" target="_blank" rel="noopener noreferrer">사이트 보기 ↗</Link>
          <form action={logout}><button className={styles.topLink} type="submit">로그아웃</button></form>
        </div>
      </header>
      <main className={styles.workspace}>{children}</main>
    </div>
  );
}
