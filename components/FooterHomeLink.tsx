"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// The footer logo: leads home; on the homepage it scrolls back to the top, as the header logo does.
export function FooterHomeLink({ className, children }: { className?: string; children: ReactNode }) {
  const onHomepage = usePathname() === "/";
  return (
    <Link href="/" className={className} onClick={(event) => {
      if (!onHomepage || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }}>{children}</Link>
  );
}
