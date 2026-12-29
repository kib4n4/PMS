import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "pms_access";

// Route-level RBAC gate — real authorization enforcement lives in server API
// route handlers and DRF permission classes; this prevents wrong-role or
// expired sessions from rendering protected dashboards.
const ROLE_ROUTES: Record<string, string[] | "super_admin_only"> = {
  "/landlord": ["landlord"],
  "/reseller": ["reseller"],
  "/investor": ["investor"],
  "/caretaker": ["caretaker"],
  "/admin": "super_admin_only",
};

type JwtPayload = {
  role?: string;
  is_super_admin?: boolean;
  token_type?: string;
  exp?: number;
};

function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1] || !parts[2]) return null;
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as JwtPayload;
    if (payload.token_type && payload.token_type !== "access") return null;
    if (typeof payload.exp !== "number" || payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const matchedRoute = Object.keys(ROLE_ROUTES).find(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (!matchedRoute) {
    return NextResponse.next();
  }

  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const payload = token ? decodeJwtPayload(token) : null;

  if (!payload) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isSuperAdmin = Boolean(payload.is_super_admin);
  const allowed = ROLE_ROUTES[matchedRoute];
  const roleAllowed = isSuperAdmin || (allowed !== "super_admin_only" && allowed.includes(payload.role ?? ""));

  if (!roleAllowed) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/landlord/:path*", "/reseller/:path*", "/investor/:path*", "/caretaker/:path*", "/admin/:path*"],
};
