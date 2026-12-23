"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { AdminToast, StatusBadge } from "./ui";

type Receipt = { id: string; href: string };
const PublicationContext = createContext<{ receipt: Receipt | null; setReceipt: Dispatch<SetStateAction<Receipt | null>> } | null>(null);

export function PublicationProvider({ children }: { children: ReactNode }) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const path = usePathname();
  // The editor publishes from inside its frame and then loads the column
  // list in the top window; the receipt travels through sessionStorage.
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem("glory-publication-receipt");
      if (!stored) return;
      sessionStorage.removeItem("glory-publication-receipt");
      const value = JSON.parse(stored) as Receipt;
      if (value && typeof value.id === "string" && typeof value.href === "string") queueMicrotask(() => setReceipt(value));
    } catch {}
  }, [path]);
  // A page that is not the editor must never stay inside the editor's frame
  // (for example after a server action redirects to the column list).
  // Other admin frames, such as the column preview, are left alone.
  useEffect(() => {
    if (window.self === window.top) return;
    let parentPath = "";
    try { parentPath = window.parent.location.pathname; } catch { return; }
    if (!/^\/admin\/columns\/[^/]+\/edit$/.test(parentPath)) return;
    const isEditor = window.location.pathname === parentPath && new URLSearchParams(window.location.search).get("frame") === "1";
    if (!isEditor) window.top?.location.replace(window.location.href);
  }, [path]);
  return <PublicationContext.Provider value={{ receipt, setReceipt }}>
    {children}
    {receipt && path === "/admin/columns" ? <PublicationToast href={receipt.href} onClose={() => setReceipt(null)} /> : null}
  </PublicationContext.Provider>;
}

export function usePublicationReceipt() {
  return useContext(PublicationContext)?.setReceipt;
}

export function PublishedColumnBadge({ id, example }: { id: string; example?: boolean }) {
  const { receipt } = useContext(PublicationContext) ?? {};
  return receipt?.id === id || example ? <StatusBadge status="published">NEW</StatusBadge> : null;
}

export function PublicationToast({ href, onClose }: { href: string; onClose?: () => void }) {
  return <AdminToast title="발행되었습니다" href={href} onClose={onClose}>
    칼럼 메인·홈 최신 칼럼·사이트맵에 반영했습니다.
  </AdminToast>;
}
