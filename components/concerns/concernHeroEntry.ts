type Hero = HTMLElement & { concernHeroStop?: () => void };
type Size = { width: number; height: number; safe: number };

// The first screen of /concerns up to 900px wide: keeps the window height it opened
// with, so the browser's address bar cannot change it, and starts the entrance once
// (the animations themselves are in ConcernHero.module.css).
// It also runs as an inline script before the first paint, from its own source text:
// it must not use anything from outside the function.
export function startConcernHero(section: HTMLElement | null) {
  const hero = section as Hero | null;
  if (!hero) return () => {};
  if (hero.concernHeroStop) return hero.concernHeroStop;

  const store = window as Window & { concernHeroSize?: Size };
  const root = document.documentElement;
  const narrow = window.matchMedia("(max-width: 900px)");
  const photo = hero.querySelector("img");
  const timers: number[] = [];
  let width = root.clientWidth;
  let settle = 0;

  const lock = () => {
    if (!narrow.matches) {
      hero.style.removeProperty("--full");
      hero.style.removeProperty("--safe");
      return;
    }
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;top:0;visibility:hidden;box-sizing:content-box;height:100vh;height:100svh;padding-bottom:env(safe-area-inset-bottom)";
    hero.appendChild(probe);
    const measured = getComputedStyle(probe);
    const zoom = window.visualViewport ? window.visualViewport.scale : 1;
    const size = { width, height: Math.min(parseFloat(measured.height), Math.round(window.innerHeight * zoom)), safe: parseFloat(measured.paddingBottom) || 0 };
    probe.remove();
    // Coming back to the page keeps its height, for the scroll position to fit.
    const before = store.concernHeroSize;
    if (before && before.width === width && before.height <= size.height) { size.height = before.height; size.safe = before.safe; }
    store.concernHeroSize = size;
    hero.style.setProperty("--full", `${size.height}px`);
    hero.style.setProperty("--safe", `${size.safe}px`);
  };

  const finish = () => {
    hero.dataset.words = "done";
    if (hero.dataset.photo) hero.dataset.photo = "done";
  };
  // after: the photo leads and the words follow; now: the words do not wait for it.
  const enter = (words: "after" | "now") => {
    if (hero.dataset.words) return;
    hero.dataset.words = words;
    timers.push(window.setTimeout(() => { hero.dataset.words = "done"; }, 2600));
  };
  const showPhoto = () => {
    if (hero.dataset.photo) return;
    hero.dataset.photo = "in";
    timers.push(window.setTimeout(() => { hero.dataset.photo = "done"; }, 1700));
    enter(photo && photo.naturalWidth ? "after" : "now");
  };

  // Only another width (a turned phone) measures again; its height may follow a little later.
  const resize = () => {
    if (root.clientWidth === width) return;
    width = root.clientWidth;
    finish();
    store.concernHeroSize = undefined;
    lock();
    window.clearTimeout(settle);
    settle = window.setTimeout(() => { store.concernHeroSize = undefined; lock(); }, 400);
  };

  lock();
  if (!photo || photo.complete) showPhoto();
  else {
    photo.addEventListener("load", showPhoto);
    photo.addEventListener("error", showPhoto);
    timers.push(window.setTimeout(() => enter("now"), 750));
  }
  window.addEventListener("resize", resize);

  hero.concernHeroStop = () => {
    timers.forEach((timer) => window.clearTimeout(timer));
    window.clearTimeout(settle);
    window.removeEventListener("resize", resize);
    photo?.removeEventListener("load", showPhoto);
    photo?.removeEventListener("error", showPhoto);
    hero.concernHeroStop = undefined;
  };
  return hero.concernHeroStop;
}

export const concernHeroBootstrap = `(${startConcernHero.toString()})(document.currentScript.parentElement)`;
