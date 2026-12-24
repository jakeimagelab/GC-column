"use client";

import { useLayoutEffect } from "react";
import { useRouter } from "next/navigation";
import { capture, flipMotionAllowed, homeRootTop, plainClick, play, takePending, type FlipTarget } from "@/lib/doctorFlip";

const PROFILE_PATH = "/doctor/lee-ho";

function anchorTo(event: MouseEvent, pathname: string) {
  const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
  if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download") || anchor.hasAttribute("data-home-link-disabled")) return null;
  const url = new URL(anchor.href, window.location.href);
  if (url.origin !== window.location.origin || url.pathname !== pathname || url.search || url.hash) return null;
  return anchor;
}

function visibleRoot(within: ParentNode = document) {
  return Array.from(within.querySelectorAll<HTMLElement>("[data-doctor-flip-root]")).find((root) => root.getClientRects().length > 0) ?? null;
}

function instantScroll(top: number) {
  window.scrollTo({ top: Math.max(0, top), left: 0, behavior: "instant" });
}

function useFlipLinks(to: FlipTarget, pathname: string, accept: (anchor: HTMLAnchorElement) => HTMLElement | null) {
  const router = useRouter();
  useLayoutEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!plainClick(event) || !flipMotionAllowed()) return;
      const anchor = anchorTo(event, pathname);
      const root = anchor ? accept(anchor) : null;
      if (!root || !capture(root, to)) return;
      // Navigate without the router's own scroll: the next page sets it before
      // its first paint, so the motion starts from exactly what is on screen.
      event.preventDefault();
      router.push(pathname, { scroll: false });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [accept, pathname, router, to]);
}

const acceptHomeLink = (anchor: HTMLAnchorElement) => anchor.closest<HTMLElement>("[data-doctor-flip-root]");

// Home: sends the section to the profile and receives it back.
export function DoctorFlipHome({ photoSrc }: { photoSrc?: string }) {
  useFlipLinks("profile", PROFILE_PATH, acceptHomeLink);

  // Warm the profile photo so the motion never waits on it.
  useLayoutEffect(() => {
    if (!photoSrc) return;
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 1200));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = idle(() => {
      const image = new Image();
      image.decoding = "async";
      image.src = photoSrc;
      void image.decode().catch(() => undefined);
    });
    return () => cancel(handle);
  }, [photoSrc]);

  useLayoutEffect(() => {
    const taken = takePending("home");
    if (!taken) return;
    const root = visibleRoot();
    if (!root) {
      taken.record.ghosts.forEach((copy) => copy.remove());
      return;
    }
    const main = root.closest("main");
    const sectionTop = root.getBoundingClientRect().top + window.scrollY;
    instantScroll(sectionTop - (homeRootTop() ?? 0));
    if (!taken.fresh) return;
    // Hold the section's own reveal motions and the page entry fade.
    root.setAttribute("data-motion-skip", "");
    if (main) main.style.animation = "none";
    const late = Array.from(root.querySelectorAll<HTMLElement>("[data-doctor-late]"));
    return play(root, taken.record, late);
  }, []);

  return null;
}

// Only while the first screen is still in view; deep in the page a home link
// is an ordinary link to the top of the homepage.
const acceptProfileLink = () => (window.scrollY > window.innerHeight * 0.6 ? null : visibleRoot());

// Profile: receives the section from home and sends it back on a home link.
export function DoctorFlipProfile() {
  useFlipLinks("home", "/", acceptProfileLink);

  useLayoutEffect(() => {
    const taken = takePending("profile");
    if (!taken) return;
    instantScroll(0);
    const root = visibleRoot();
    if (!root || !taken.fresh) {
      taken.record.ghosts.forEach((copy) => copy.remove());
      return;
    }
    const main = root.closest("main") ?? document;
    const late = Array.from(main.querySelectorAll<HTMLElement>("[data-doctor-late]"));
    return play(root, taken.record, late);
  }, []);

  return null;
}
