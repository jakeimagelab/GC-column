"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
    wcs_add?: { wa: string };
    wcs?: { inflow?: (hostname: string) => void };
    wcs_do?: () => void;
    fbq?: MetaQueue;
    _fbq?: MetaQueue;
  }
}
type MetaQueue = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push?: MetaQueue;
  loaded: boolean;
  version: string;
};

function ensureMetaQueue() {
  if (window.fbq) return window.fbq;
  const queue = ((...args: unknown[]) => {
    if (queue.callMethod) queue.callMethod(...args);
    else queue.queue.push(args);
  }) as MetaQueue;
  queue.queue = [];
  queue.push = queue;
  queue.loaded = true;
  queue.version = "2.0";
  window._fbq ??= queue;
  window.fbq = queue;
  return queue;
}

const aiSources: Record<string, string> = {
  "chatgpt.com": "chatgpt",
  "chat.openai.com": "chatgpt",
  "perplexity.ai": "perplexity",
  "gemini.google.com": "gemini",
  "copilot.microsoft.com": "copilot",
  "claude.ai": "claude",
};

export function SiteAnalytics({ gaId, naverId, metaId }: { gaId?: string; naverId?: string; metaId?: string }) {
  const pathname = usePathname();
  const id = gaId && /^G-[A-Z0-9]+$/.test(gaId) ? gaId : "";
  const publicPage = Boolean(pathname && pathname !== "/admin" && !pathname.startsWith("/admin/"));
  const isPublic = publicPage && Boolean(id);
  const configuredId = useRef<string | null>(null);
  const configuredMeta = useRef<string | null>(null);
  const lastNaver = useRef("");
  const lastMeta = useRef("");
  const naver = naverId && /^[\w-]+$/.test(naverId) ? naverId : "";
  const meta = metaId && /^\d+$/.test(metaId) ? metaId : "";

  useLayoutEffect(() => {
    if (!id) return;
    // Next.js can retain the loaded script during client navigation.
    const flags = window as unknown as Record<string, unknown>;
    const flag = `ga-disable-${id}`;
    flags[flag] = !isPublic;
    return () => { flags[flag] = true; };
  }, [id, isPublic]);

  useEffect(() => {
    if (!isPublic) return;
    if (configuredId.current !== id) {
      window.dataLayer ||= [];
      // The Google tag recognizes the standard gtag arguments object in dataLayer.
      // eslint-disable-next-line prefer-rest-params
      window.gtag ||= function gtag() { window.dataLayer.push(arguments); };
      window.gtag("js", new Date());
      window.gtag("config", id);
      configuredId.current = id;

      const referrerHost = (() => {
        try { return document.referrer ? new URL(document.referrer).hostname : ""; } catch { return ""; }
      })();
      const source = aiSources[referrerHost];
      if (source) window.gtag("event", "ai_referral", { source });
    }

    const contact = (event: MouseEvent) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>("a, button");
      if (!target) return;
      const href = target instanceof HTMLAnchorElement ? target.href : "";
      const text = target.textContent?.trim() ?? "";
      const explicit = target.dataset.contactType;
      const type = explicit || (href.startsWith("tel:") ? "phone" : /카톡|카카오/.test(text + href) ? "kakao" : /예약|상담/.test(text) ? "reservation" : "");
      if (type) window.gtag?.("event", "contact_click", { contact_type: type, link_url: href || undefined });
    };
    document.addEventListener("click", contact);
    return () => document.removeEventListener("click", contact);
  }, [id, isPublic]);

  useEffect(() => {
    if (!publicPage) {
      lastNaver.current = "";
      lastMeta.current = "";
      return;
    }
    if (!meta) return;
    const queue = ensureMetaQueue();
    if (configuredMeta.current !== meta) {
      queue("set", "autoConfig", false, meta);
      queue("init", meta);
      configuredMeta.current = meta;
    }
    if (lastMeta.current !== `${meta}:${pathname}`) {
      queue("trackSingle", meta, "PageView");
      lastMeta.current = `${meta}:${pathname}`;
    }
  }, [meta, pathname, publicPage]);

  function naverPageView() {
    if (location.pathname === "/admin" || location.pathname.startsWith("/admin/") || !naver || !window.wcs_do) return;
    const key = `${naver}:${location.pathname}`;
    if (lastNaver.current === key) return;
    window.wcs_add = { wa: naver };
    window.wcs?.inflow?.(location.hostname);
    window.wcs_do();
    lastNaver.current = key;
  }
  return publicPage ? <>
    {id ? <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`} strategy="afterInteractive" /> : null}
    {naver ? <Script key={pathname} src="https://wcs.naver.net/wcslog.js" strategy="afterInteractive" onReady={naverPageView} /> : null}
    {meta ? <Script src="https://connect.facebook.net/en_US/fbevents.js" strategy="afterInteractive" /> : null}
  </> : null;
}
