"use client";

import { useState, useTransition } from "react";
import { publishPromoPage } from "@/app/admin/promoActions";
import { AdminButton, AdminCard, adminButtonClass } from "@/app/admin/ui";
import styles from "./promotions.module.css";

const savedTime = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "long", timeStyle: "short" });

/** The separate promo page (/promo): open its editor, publish it, copy its link. */
export function PromoPageCard({ state, link }: {
  state: { published: boolean; savedAt: string | null; ready: boolean } | null;
  link: string;
}) {
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [pending, startTransition] = useTransition();

  function publish(published: boolean) {
    if (!state?.savedAt) return;
    const version = state.savedAt;
    startTransition(async () => {
      try {
        const result = await publishPromoPage(published, version);
        setMessage(result.ok ? undefined : { ok: false, text: result.message });
      } catch {
        setMessage({ ok: false, text: "변경하지 못했습니다. 다시 시도해 주세요." });
      }
    });
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage({ ok: true, text: "링크를 복사했습니다." });
    } catch {
      setMessage({ ok: false, text: `복사하지 못했습니다. 이 주소를 직접 복사해 주세요: ${link}` });
    }
  }

  return <AdminCard className={styles.pageCard} aria-label="프로모션 페이지" data-promo-card>
    <div className={styles.cardCopy}>
      <div><h2>프로모션 페이지</h2></div>
      {!state ? <p>불러오지 못했습니다. 잠시 후 새로고침해 주세요.</p>
        : !state.ready ? <p>Supabase에서 0016_promo_page.sql을 실행하면 저장하고 공개할 수 있습니다.</p>
          : <p>마지막 저장 {state.savedAt ? savedTime.format(new Date(state.savedAt)) : "없음"}</p>}
      {message ? <p role="status" className={message.ok ? styles.success : styles.error}>{message.text}</p> : null}
    </div>
    <div className={styles.actions}>
      <button type="button" role="switch" aria-checked={Boolean(state?.published)} aria-label="프로모션 페이지 공개" className={styles.switch}
        disabled={pending || !state?.savedAt} onClick={() => publish(!state?.published)}><i aria-hidden="true" />{state?.published ? "공개" : "비공개"}</button>
      <AdminButton variant="ghost" onClick={copy}>링크 복사</AdminButton>
      {/* A full page load: the browser's back button then asks about unsaved changes. */}
      <a href="/admin/promo" className={adminButtonClass("primary")}>편집하기</a>
    </div>
  </AdminCard>;
}
