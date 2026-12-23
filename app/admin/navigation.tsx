"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import styles from "./admin.module.css";

const links = [
  { href: "/admin", label: "대시보드" },
  { href: "/admin/columns", label: "칼럼" },
  { href: "/admin/promotions", label: "프로모션" },
  { href: "/admin/popups", label: "메인 팝업" },
  { href: "/admin/settings", label: "사이트 설정" },
  { href: "/admin/geo", label: "GEO 레이더" },
];

export function AdminNavigation() {
  const pathname = usePathname();
  const navigation = useRef<HTMLElement>(null);

  // The whole top bar scrolls sideways on narrow screens: keep the current menu in view.
  useEffect(() => {
    const menu = navigation.current?.parentElement;
    const active = navigation.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!menu || !active || menu.scrollWidth <= menu.clientWidth) return;
    const menuBounds = menu.getBoundingClientRect();
    const activeBounds = active.getBoundingClientRect();
    if (activeBounds.left < menuBounds.left) menu.scrollLeft += activeBounds.left - menuBounds.left;
    if (activeBounds.right > menuBounds.right) menu.scrollLeft += activeBounds.right - menuBounds.right + 8;
  }, [pathname]);

  return (
    <nav ref={navigation} aria-label="관리자 메뉴" className={styles.navigation}>
      {links.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
