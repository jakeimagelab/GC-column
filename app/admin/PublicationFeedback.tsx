"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { AdminToast, StatusBadge } from "./ui";

type Receipt = { id: string; href: string };
const PublicationContext = createContext<{ receipt: Receipt | null; setReceipt: Dispatch<SetStateAction<Receipt | null>> } | null>(null);

export function PublicationProvider({ children }: { children: ReactNode }) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const path = usePathname();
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
