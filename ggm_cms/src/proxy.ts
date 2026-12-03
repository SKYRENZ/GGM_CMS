import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

const AUTH_ENTRY_ROUTES = new Set(["/login", "/register"]);
const AUTH_STATUS_ROUTES = new Set(["/pending", "/change-password"]);

function redirectWithCookies(
  url: URL,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(url);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie.name, cookie.value, cookie);
  });
  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  if (pathname === "/dashboard") {
    const targetUrl = new URL(user ? "/" : "/login", request.url);
    return redirectWithCookies(targetUrl, supabaseResponse);
  }

  // Authenticated users cannot access /login or /register
  if (AUTH_ENTRY_ROUTES.has(pathname)) {
    if (user) {
      return redirectWithCookies(new URL("/", request.url), supabaseResponse);
    }
    return supabaseResponse;
  }

  // /pending and /change-password require an active auth session
  if (AUTH_STATUS_ROUTES.has(pathname)) {
    if (!user) {
      return redirectWithCookies(
        new URL("/login", request.url),
        supabaseResponse
      );
    }
    return supabaseResponse;
  }

  // All other matched routes are protected
  if (!user) {
    return redirectWithCookies(
      new URL("/login", request.url),
      supabaseResponse
    );
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
