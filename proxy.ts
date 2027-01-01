import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { isAdminPreview } from "@/lib/adminPreview";
import { PROMO_HOST, PROMO_ORIGIN, PROMO_PATH } from "@/lib/promoUrl";
import { resolveRedirect } from "@/lib/redirectLookup";
import { normalizeRedirectPath } from "@/lib/redirectPaths";
import { SITE_URL } from "@/lib/site";
import { isProductionSiteHost } from "@/lib/site-url.mjs";
import { getSupabaseConfig } from "@/lib/supabase/config";

async function protectAdmin(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!isAdminPreview() && request.nextUrl.pathname !== "/admin/login") {
    const config = getSupabaseConfig();
    const client = config ? createServerClient(config.url, config.anonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookies, headers) {
          for (const { name, value } of cookies) request.cookies.set(name, value);
          response = NextResponse.next({ request, headers });
          for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
        },
      },
    }) : null;
    const claims = await client?.auth.getClaims();
    if (!claims?.data?.claims?.sub) {
      const redirect = NextResponse.redirect(new URL("/admin/login", request.url));
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      response = redirect;
    }
  }
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

async function resolveResponse(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const indexNowKey = process.env.INDEXNOW_KEY?.trim();

  if (indexNowKey && pathname === `/${indexNowKey}.txt`) {
    return new Response(indexNowKey, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const lowerPath = pathname.replace(/%[\da-f]{2}|[A-Z]/gi, (part) => part.startsWith("%") ? part : part.toLowerCase());
  if (pathname !== lowerPath || (pathname.length > 1 && pathname.endsWith("/"))) {
    const url = request.nextUrl.clone();
    url.pathname = lowerPath.replace(/\/+$/, "") || "/";
    return NextResponse.redirect(url, 301);
  }

  if (pathname === "/admin/seo" && (request.method === "GET" || request.method === "HEAD")) {
    const url = new URL("/admin/settings?tab=column", request.url);
    const id = request.nextUrl.searchParams.get("id");
    if (id) url.searchParams.set("id", id);
    return NextResponse.redirect(url, 301);
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) return protectAdmin(request);

  if ((request.method === "GET" || request.method === "HEAD") && pathname !== "/") {
    const source = normalizeRedirectPath(pathname);
    const target = source && await resolveRedirect(source);
    if (target) {
      const url = request.nextUrl.clone();
      url.pathname = target;
      const response = NextResponse.redirect(url, 301);
      response.headers.set("Cache-Control", "no-cache");
      return response;
    }
  }
  return NextResponse.next();
}

// The promo page has its own host (NEXT_PUBLIC_PROMO_URL): "/" there is /promo
// and every other page belongs to the clinic site. Without the variable
// nothing here applies and /promo opens in place.
function promoResponse(request: NextRequest, hostname: string) {
  if (!PROMO_ORIGIN) return null;
  const { pathname, search } = request.nextUrl;
  if (hostname === PROMO_HOST) {
    if (pathname.startsWith("/_next/")) return NextResponse.next();
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = PROMO_PATH;
      return NextResponse.rewrite(url);
    }
    // Joined as text: a path such as //example.com must not become a host.
    return NextResponse.redirect(pathname === PROMO_PATH ? `${PROMO_ORIGIN}/${search}` : `${SITE_URL}${pathname}${search}`, 307);
  }
  return isProductionSiteHost(hostname) && pathname === PROMO_PATH ? NextResponse.redirect(`${PROMO_ORIGIN}/${search}`, 307) : null;
}

export async function proxy(request: NextRequest) {
  const hostname = (request.headers.get("host") ?? request.nextUrl.hostname).toLowerCase().split(":")[0];
  const response = promoResponse(request, hostname) ?? await resolveResponse(request);
  if (!isProductionSiteHost(hostname) && !response.headers.has("X-Robots-Tag")) {
    response.headers.set("X-Robots-Tag", "noindex");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:png|jpg|jpeg|gif|webp|avif|ico|css|js|map|woff|woff2)$).*)"],
};
