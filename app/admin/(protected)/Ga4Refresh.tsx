"use client";

import { useActionState } from "react";
import { AdminButton } from "@/app/admin/ui";
import { refreshGa4 } from "@/app/admin/ga4Actions";
import styles from "./dashboard.module.css";

export function Ga4Refresh({ available, updatedAt, updateLabel }: { available: boolean; updatedAt?: string; updateLabel?: string }) {
  const [message, action, pending] = useActionState(refreshGa4, "");
  return <div className={styles.refresh}>
    <form action={action}>
      <span>GA4 ·</span>
      {updatedAt ? <time dateTime={updatedAt}>업데이트 {updateLabel}</time> : <span>업데이트 —</span>}
      <span aria-hidden="true">·</span>
      <AdminButton type="submit" variant="ghost" disabled={!available || pending} aria-label="방문 통계 새로고침">
        {pending ? "갱신 중…" : "새로고침"}
      </AdminButton>
    </form>
    <p role="status">{message}</p>
  </div>;
}
