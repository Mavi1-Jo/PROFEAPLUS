import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/resend-confirmation",
  "/auth/callback",
  "/terminos",
  "/privacidad",
  "/reaceptar-terminos",
];

// PROFEA-689/690: the fictional demo (static data, no private queries, no AI) is the only
// /app route reachable without a session. Exact match: sub-paths and lookalikes stay private (H-19).
const PUBLIC_DEMO_PATH = "/app/demo-piloto";

function isPublicDemoPath(pathname: string): boolean {
  return pathname === PUBLIC_DEMO_PATH || pathname === PUBLIC_DEMO_PATH + "/";
}

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

function createRedirectResponse(url: URL, sourceResponse: NextResponse): NextResponse {
  const redirectResponse = NextResponse.redirect(url);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  // Network-level /app authentication defense (H-19)
  if (!user && !isPublicDemoPath(pathname) && (pathname === "/app" || pathname.startsWith("/app/"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return createRedirectResponse(url, supabaseResponse);
  }

  // Redirect authenticated users away from auth pages, EXCEPT /reset-password, /auth/callback, and legal pages
  if (
    user &&
    isPublicPath(pathname) &&
    pathname !== "/terminos" &&
    pathname !== "/privacidad" &&
    // PROFEA-78: el formulario ARCOP también es para quien ya inició sesión.
    !pathname.startsWith("/privacidad/") &&
    pathname !== "/reaceptar-terminos" &&
    pathname !== "/reset-password" &&
    pathname !== "/auth/callback"
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/app";
    return createRedirectResponse(url, supabaseResponse);
  }

  return supabaseResponse;
}
