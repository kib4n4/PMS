// frontend/lib/security.ts
// Server-only security primitives: HMAC-SHA256 signing/fingerprinting,
// CSRF same-origin enforcement, sliding-window rate limiting, SSRF URL
// validation, RBAC role guards, and live 10-point security benchmark.

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";

const FALLBACK_KEY = crypto.randomBytes(32).toString("hex");
const globalForSec = globalThis as unknown as {
  __makaoSessionSecret?: string;
  __makaoRateBuckets?: Map<string, { timestamps: number[]; expiresAt: number }>;
};

const MAX_RATE_LIMIT_BUCKETS = 10_000;

export function getSessionSecret(): string {
  const configuredSecret = process.env.SESSION_SECRET;
  const isProduction = process.env.APP_ENV === "production" || process.env.NODE_ENV === "production";
  if (configuredSecret && configuredSecret.length >= 32 && !/^(dev|insecure|changeme)/i.test(configuredSecret)) {
    return configuredSecret;
  }
  if (isProduction) {
    throw new Error("SESSION_SECRET must be configured with at least 32 non-placeholder characters in production.");
  }
  if (!globalForSec.__makaoSessionSecret) {
    globalForSec.__makaoSessionSecret = FALLBACK_KEY;
  }
  const secret = globalForSec.__makaoSessionSecret ?? FALLBACK_KEY;
  globalForSec.__makaoSessionSecret = secret;
  return secret;
}

export function hmacSha256Hex(value: string, secret?: string): string {
  return crypto
    .createHmac("sha256", secret || getSessionSecret())
    .update(value, "utf8")
    .digest("hex");
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Verifies Origin (or Referer) matches the request's host and trusted proxy protocol. */
export function verifySameOrigin(request: NextRequest): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;

  const host = request.headers.get("host")?.trim().toLowerCase() || "";
  const forwardedProto = request.headers.get("x-forwarded-proto")?.trim().toLowerCase();
  const protocol = forwardedProto || request.nextUrl.protocol.replace(":", "");
  if (!host || host.includes(",") || !["http", "https"].includes(protocol)) return false;

  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(`${protocol}://${host}`).origin;
  } catch {
    return false;
  }

  const originOrReferer = request.headers.get("origin") || request.headers.get("referer");
  if (!originOrReferer) return false;
  try {
    return new URL(originOrReferer).origin === expectedOrigin;
  } catch {
    return false;
  }
}

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  if (!globalForSec.__makaoRateBuckets) {
    globalForSec.__makaoRateBuckets = new Map();
  }
  const buckets = globalForSec.__makaoRateBuckets;
  const now = Date.now();
  const prev = buckets.get(key);
  const active = (prev?.timestamps ?? []).filter((ts) => now - ts < windowMs);
  if (active.length >= maxRequests) {
    const oldest = active[0];
    buckets.set(key, { timestamps: active, expiresAt: active[active.length - 1] + windowMs });
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)) };
  }

  if (!prev && buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.expiresAt <= now) buckets.delete(bucketKey);
    }
    if (buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
      const nextExpiry = Math.min(...Array.from(buckets.values(), (bucket) => bucket.expiresAt));
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((nextExpiry - now) / 1000)) };
    }
  }

  active.push(now);
  buckets.set(key, { timestamps: active, expiresAt: now + windowMs });
  return { allowed: true, retryAfterSec: 0 };
}

export function clientKeyFromRequest(request: NextRequest, scope: string): string {
  // X-Real-IP is overwritten by the trusted edge proxy; never trust a client-supplied X-Forwarded-For chain.
  const forwardedIp = request.headers.get("x-real-ip")?.trim() || "unknown";
  const ip = forwardedIp.length <= 64 && !forwardedIp.includes(",") ? forwardedIp : "unknown";
  return `${scope}:${ip}`;
}

export function validateFortPesaUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    // Block loopback, link-local, metadata, and RFC1918 private addresses.
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "169.254.169.254" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return host === "fortpesa.co.ke" || host.endsWith(".fortpesa.co.ke");
  } catch {
    return false;
  }
}

export function forbiddenResponse(message = "You do not have permission to perform this action."): NextResponse {
  return NextResponse.json({ detail: message }, { status: 403 });
}

export function csrfRejectedResponse(): NextResponse {
  return NextResponse.json({ detail: "Cross-origin request rejected." }, { status: 403 });
}

export function rateLimitedResponse(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { detail: "Too many requests. Please wait a moment before trying again." },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}

export type SecurityCheckItem = {
  id: string;
  title: string;
  passed: boolean;
  detail: string;
  scope: "runtime" | "app" | "isolation" | "docker";
};

export function evaluateAppSecurityBenchmark(isolationCheck: { ok: boolean; detail: string }) {
  const unavailable = "Not verifiable in frontend-only mode; connect the Django security audit.";
  const checks: SecurityCheckItem[] = [
    {
      id: "secret_key",
      title: "Strong Secret Key",
      passed: false,
      detail: unavailable,
      scope: "runtime",
    },
    {
      id: "encryption_key",
      title: "Field-Level Encryption Key",
      passed: false,
      detail: unavailable,
      scope: "runtime",
    },
    {
      id: "debug_off",
      title: "Debug Mode Disabled",
      passed: false,
      detail: unavailable,
      scope: "runtime",
    },
    {
      id: "allowed_hosts",
      title: "Explicit Allowed Hosts",
      passed: false,
      detail: unavailable,
      scope: "runtime",
    },
    {
      id: "https_hsts",
      title: "HTTPS & HSTS Enforcement",
      passed: false,
      detail: unavailable,
      scope: "runtime",
    },
    {
      id: "cookies_headers",
      title: "Hardened Cookies & Headers",
      passed: false,
      detail: unavailable,
      scope: "runtime",
    },
    {
      id: "cors_strict",
      title: "Strict CORS Allowlist",
      passed: false,
      detail: unavailable,
      scope: "runtime",
    },
    {
      id: "rate_limit_docs",
      title: "API Rate Limiting & Docs Gate",
      passed: false,
      detail: unavailable,
      scope: "app",
    },
    {
      id: "tenant_isolation",
      title: "1:1 Landlord / WhatsApp / FortPesa",
      passed: isolationCheck.ok,
      detail: isolationCheck.detail,
      scope: "isolation",
    },
    {
      id: "runtime_hardening",
      title: "Non-Root & Password Policy",
      passed: false,
      detail: unavailable,
      scope: "docker",
    },
  ];

  const score = checks.filter((c) => c.passed).length;
  return {
    score,
    maxScore: checks.length,
    environment: process.env.APP_ENV || process.env.NODE_ENV || "development",
    productionReady: score === checks.length,
    checks,
  };
}
