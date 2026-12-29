// frontend/lib/authenticated-backend-fetch.ts
// Server-only. Resolves a valid Bearer token and caller identity/role for
// every protected Next.js API route handler, enabling strict server-side RBAC.

import { NextRequest } from "next/server";
import { backendFetch } from "@/lib/backend";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/auth-cookies";

export type ResolvedUser = {
  id: string;
  username: string;
  role: string;
  is_super_admin: boolean;
  first_name?: string;
  last_name?: string;
};

export type ResolvedAccessToken = {
  accessToken: string;
  user: ResolvedUser | null;
  refreshedTokens: { access: string; refresh: string } | null;
};

export async function resolveAccessToken(request: NextRequest): Promise<ResolvedAccessToken | null> {
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!access) return null;

  const probe = await backendFetch("/api/auth/me/", {
    headers: { Authorization: `Bearer ${access}` },
  });
  if (probe.ok) {
    const user = (await probe.json().catch(() => null)) as ResolvedUser | null;
    return { accessToken: access, user, refreshedTokens: null };
  }
  if (probe.status !== 401 || !refresh) {
    return null;
  }

  const refreshResponse = await backendFetch("/api/auth/token/refresh/", {
    method: "POST",
    body: JSON.stringify({ refresh }),
  });
  if (!refreshResponse.ok) {
    return null;
  }

  const tokens = await refreshResponse.json();
  const meAfter = await backendFetch("/api/auth/me/", {
    headers: { Authorization: `Bearer ${tokens.access}` },
  });
  const user = meAfter.ok ? ((await meAfter.json().catch(() => null)) as ResolvedUser | null) : null;
  return {
    accessToken: tokens.access,
    user,
    refreshedTokens: { access: tokens.access, refresh: tokens.refresh ?? refresh },
  };
}

export function isStaffOrSuperAdmin(auth: ResolvedAccessToken): boolean {
  return Boolean(auth.user && (auth.user.is_super_admin || auth.user.role === "admin"));
}

export function isLandlordOrAdmin(auth: ResolvedAccessToken): boolean {
  return Boolean(
    auth.user && (auth.user.is_super_admin || auth.user.role === "admin" || auth.user.role === "landlord"),
  );
}

export function authHeaders(accessToken: string): HeadersInit {
  return { Authorization: `Bearer ${accessToken}` };
}

export async function safeJson<T>(response: Response, fallback: T): Promise<T> {
  if (!response.ok) return fallback;
  try {
    return (await response.json()) as T;
  } catch {
    return fallback;
  }
}
