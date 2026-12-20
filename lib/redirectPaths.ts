const oldSiteHosts = new Set(["gloryclinic.co.kr", "www.gloryclinic.co.kr", "blog.gloryclinic.co.kr"]);

export function normalizeRedirectPath(path: string) {
  try {
    const value = decodeURIComponent(path).normalize("NFC").replace(/\/+$/, "").toLowerCase() || "/";
    return path.startsWith("/") && value.length <= 500 && !value.includes("//") &&
      !/[?#%\\\p{Cc}]/u.test(value) && !/(^|\/)\.{1,2}(\/|$)/.test(value) &&
      !/^\/(admin|api|_next)(\/|$)/.test(value) && !/^\/{2}/.test(path) ? value : null;
  } catch {
    return null;
  }
}

export function parseRedirectInput(input: string, origins: string[], allowOldSite = true) {
  if (input.startsWith("/")) return normalizeRedirectPath(input);
  try {
    const url = new URL(input);
    const accepted = origins.includes(url.origin) || (allowOldSite && url.protocol === "https:" && oldSiteHosts.has(url.host));
    return accepted && !url.search && !url.hash && !url.username && !url.password
      ? normalizeRedirectPath(url.pathname) : null;
  } catch {
    return null;
  }
}
