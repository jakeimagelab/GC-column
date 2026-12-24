// Connected motion between the home "원장 소개" section and /doctor/lee-ho.
//
// On a click the source page records where six shared elements sit on screen
// (and keeps copies of its other visible text to fade out). The next page reads
// that record in a layout effect, before its first paint, starts each shared
// element at the recorded spot and moves it home with transform only.
// The record lives in this module, so it survives client-side navigation but
// not a reload, a direct visit or a search entry: those never animate.

import { isVisualEditingMode } from "./motion";

export const FLIP_ROLES = ["plane", "photo", "word", "eyebrow", "name", "years"] as const;
export type FlipRole = (typeof FLIP_ROLES)[number];
export type FlipTarget = "profile" | "home";

type Box = { x: number; y: number; w: number; h: number };
export type Pending = {
  to: FlipTarget;
  at: number;
  boxes: Partial<Record<FlipRole, Box>>;
  ghosts: HTMLElement[];
  // Where the source root's top sat in the viewport (home → profile only).
  rootTop: number | null;
};

export const FLIP_DURATION = 1100;
export const FLIP_EASING = "cubic-bezier(.62,0,.12,1)";
const LATE_DURATION = 500;
const LATE_DELAY = FLIP_DURATION - LATE_DURATION;
const GHOST_DURATION = 260;
const PENDING_TTL = 10_000;

let pending: Pending | null = null;
// The home scroll offset of the doctor section when the profile was opened.
let lastHomeRootTop: number | null = null;

const textRoles = new Set<FlipRole>(["eyebrow", "name", "years"]);

function toBox(rect: DOMRect): Box {
  return { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
}

function visible(element: Element) {
  return element.getClientRects().length > 0;
}

export function flipMotionAllowed() {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !isVisualEditingMode();
}

export function plainClick(event: MouseEvent) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && !event.defaultPrevented;
}

export function findRole(root: HTMLElement, role: FlipRole) {
  const selector = `[data-doctor-flip="${role}"]`;
  const element = (root.matches(selector) ? root : root.querySelector<HTMLElement>(selector)) ??
    (role === "photo" ? root.querySelector<HTMLElement>("[data-motion-photo]") : null);
  return element && visible(element) ? element : null;
}

// Text is measured by its glyph run, not its block box: a heading block spans
// the whole column on one page and a narrow card on the other.
function measure(element: HTMLElement, role: FlipRole): Box {
  if (textRoles.has(role)) {
    const range = document.createRange();
    range.selectNodeContents(element);
    const rect = range.getBoundingClientRect();
    if (rect.width && rect.height) return toBox(rect);
  }
  return toBox(element.getBoundingClientRect());
}

function onScreen(rect: DOMRect) {
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
}

const inheritedStyles = [
  "font-family", "font-size", "font-weight", "line-height", "letter-spacing", "color", "text-align",
  "word-break", "white-space", "display", "flex-direction", "align-items", "justify-content", "gap",
  "grid-template-columns", "padding", "border-top", "border-bottom",
];

// A fixed copy of text that will not move, so it can fade out after the route changes.
function ghost(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  if (!onScreen(rect)) return null;
  const computed = window.getComputedStyle(element);
  const copy = element.cloneNode(true) as HTMLElement;
  copy.removeAttribute("id");
  copy.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
  copy.querySelectorAll("[data-doctor-flip]").forEach((node) => node.removeAttribute("data-doctor-flip"));
  for (const property of inheritedStyles) copy.style.setProperty(property, computed.getPropertyValue(property));
  Object.assign(copy.style, {
    position: "fixed",
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: "0",
    boxSizing: "border-box",
    zIndex: "50",
    pointerEvents: "none",
    transform: "none",
    opacity: "1",
    animation: "none",
    transition: "none",
  });
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  return copy;
}

export function capture(root: HTMLElement, to: FlipTarget) {
  const boxes: Partial<Record<FlipRole, Box>> = {};
  for (const role of FLIP_ROLES) {
    const element = findRole(root, role);
    if (!element) continue;
    const box = measure(element, role);
    if (box.w > 0 && box.h > 0) boxes[role] = box;
  }
  // Nothing of the section is on screen (scrolled far away): no motion.
  const anyOnScreen = Object.values(boxes).some((box) => box.y + box.h > 0 && box.y < window.innerHeight);
  if (!boxes.photo || !anyOnScreen) {
    pending = null;
    return false;
  }
  const ghosts = Array.from(root.querySelectorAll<HTMLElement>("[data-doctor-late]"))
    .filter(visible)
    .map(ghost)
    .filter((copy): copy is HTMLElement => Boolean(copy));
  const rootTop = to === "profile" ? root.getBoundingClientRect().top : null;
  if (rootTop !== null) lastHomeRootTop = rootTop;
  pending = { to, at: performance.now(), boxes, ghosts, rootTop };
  return true;
}

export function cancelPending() {
  pending = null;
}

// A record for this page, or null. `fresh` is false when the route took too
// long to arrive: the caller still fixes the scroll position but skips the motion.
export function takePending(to: FlipTarget) {
  const current = pending;
  pending = null;
  if (!current || current.to !== to) return null;
  const fresh = performance.now() - current.at <= PENDING_TTL;
  if (!fresh) current.ghosts.forEach((copy) => copy.remove());
  return { record: current, fresh };
}

export function homeRootTop() {
  return lastHomeRootTop;
}

type Moving = { element: HTMLElement; from: string; inline: boolean; inner?: { element: HTMLElement; from: string } };

function waitForImage(root: HTMLElement) {
  const image = findRole(root, "photo")?.querySelector("img");
  if (!image) return Promise.resolve();
  const decoded = image.complete ? image.decode() : new Promise<void>((resolve) => {
    image.addEventListener("load", () => resolve(), { once: true });
    image.addEventListener("error", () => resolve(), { once: true });
  }).then(() => image.decode());
  // Never hold the page for long: a slow image simply starts in place.
  return Promise.race([decoded.catch(() => undefined), new Promise((resolve) => window.setTimeout(resolve, 700))]);
}

// Runs inside a layout effect, after the caller has set the final scroll
// position. Returns a cleanup that ends the motion at once.
export function play(root: HTMLElement, record: Pending, late: HTMLElement[], options: { onStart?: () => void; onEnd?: () => void } = {}) {
  const moving: Moving[] = [];
  const fadeIn = [...late];

  const elements = FLIP_ROLES.map((role) => findRole(root, role));
  for (const [index, role] of FLIP_ROLES.entries()) {
    const element = elements[index];
    if (!element) continue;
    // A plane that holds the other shared elements (the mobile home section)
    // is measured as a source but never moved itself.
    if (elements.some((other) => other && other !== element && element.contains(other))) continue;
    const from = record.boxes[role];
    // An element the other page does not show just appears with the late text.
    if (!from) {
      fadeIn.push(element);
      continue;
    }
    // Transforms do not apply to inline boxes (the mobile home eyebrow).
    const inline = window.getComputedStyle(element).display === "inline";
    if (inline) element.style.display = "inline-block";
    const to = measure(element, role);
    if (!to.w || !to.h) {
      if (inline) element.style.removeProperty("display");
      continue;
    }
    const box = element.getBoundingClientRect();
    const sx = from.w / to.w;
    const sy = from.h / to.h;
    const tx = from.x - box.left - sx * (to.x - box.left);
    const ty = from.y - box.top - sy * (to.y - box.top);
    const item: Moving = { element, inline, from: `translate3d(${tx}px, ${ty}px, 0) scale(${sx}, ${sy})` };
    // Photos whose frames differ in shape: the frame stretches, the picture
    // inside is counter-scaled so it keeps its own proportions.
    if (role === "photo" && Math.abs(sx / sy - 1) > 0.004) {
      const inner = element.querySelector<HTMLElement>("[data-doctor-flip-inner]") ?? element.querySelector<HTMLElement>("img");
      if (inner) item.inner = { element: inner, from: `scale(1, ${sx / sy})` };
    }
    moving.push(item);
  }

  if (!moving.length) {
    record.ghosts.forEach((copy) => copy.remove());
    return () => undefined;
  }

  // First paint: everything sits where the previous page left it.
  root.setAttribute("data-doctor-flipping", "");
  for (const { element, from, inner } of moving) {
    element.style.transformOrigin = "0 0";
    element.style.transform = from;
    element.style.willChange = "transform";
    if (inner) {
      inner.element.style.transformOrigin = "50% 0";
      inner.element.style.transform = inner.from;
    }
  }
  for (const element of fadeIn) element.style.opacity = "0";
  record.ghosts.forEach((copy) => document.body.appendChild(copy));

  let animations: Animation[] = [];
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    animations.forEach((animation) => animation.cancel());
    animations = [];
    for (const { element, inner, inline } of moving) {
      element.style.removeProperty("transform");
      element.style.removeProperty("transform-origin");
      element.style.removeProperty("will-change");
      if (inline) element.style.removeProperty("display");
      if (inner) {
        inner.element.style.removeProperty("transform");
        inner.element.style.removeProperty("transform-origin");
      }
    }
    for (const element of fadeIn) element.style.removeProperty("opacity");
    record.ghosts.forEach((copy) => copy.remove());
    root.removeAttribute("data-doctor-flipping");
    options.onEnd?.();
  };

  void waitForImage(root).then(() => {
    if (finished) return;
    options.onStart?.();
    const timing = { duration: FLIP_DURATION, easing: FLIP_EASING, fill: "both" as const };
    for (const { element, from, inner } of moving) {
      animations.push(element.animate([{ transform: from }, { transform: "none" }], timing));
      element.style.removeProperty("transform");
      if (inner) {
        animations.push(inner.element.animate([{ transform: inner.from }, { transform: "none" }], timing));
        inner.element.style.removeProperty("transform");
      }
    }
    for (const element of fadeIn) {
      animations.push(element.animate(
        [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
        { duration: LATE_DURATION, delay: LATE_DELAY, easing: "cubic-bezier(.22,.61,.36,1)", fill: "both" },
      ));
      element.style.removeProperty("opacity");
    }
    for (const copy of record.ghosts) {
      animations.push(copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: GHOST_DURATION, easing: "ease-out", fill: "both" }));
    }
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(finish);
  });

  return finish;
}
