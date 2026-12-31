import { NextRequest, NextResponse } from "next/server";
import { isStaffOrSuperAdmin, resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import { backendFetch } from "@/lib/backend";
import {
  bindLandlordIsolationCredentials,
  checkLandlordIsolationIntegrity,
  getStore,
} from "@/lib/mock-backend";
import {
  checkRateLimit,
  clientKeyFromRequest,
  csrfRejectedResponse,
  evaluateAppSecurityBenchmark,
  forbiddenResponse,
  rateLimitedResponse,
  verifySameOrigin,
} from "@/lib/security";

async function getSecurityBenchmark(
  accessToken: string,
  isolation: { ok: boolean; detail: string },
) {
  if (!process.env.BACKEND_API_URL?.trim()) {
    return evaluateAppSecurityBenchmark(isolation);
  }

  const response = await backendFetch("/api/admin/security-score/", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) return null;

  const report = (await response.json().catch(() => null)) as {
    score?: number;
    max_score?: number;
    environment?: string;
    production_ready?: boolean;
    checks?: Array<{ id: string; title: string; passed: boolean; detail: string }>;
  } | null;
  if (
    !report ||
    typeof report.score !== "number" ||
    typeof report.max_score !== "number" ||
    !Array.isArray(report.checks)
  ) {
    return null;
  }

  return {
    score: report.score,
    maxScore: report.max_score,
    environment: report.environment || "unknown",
    productionReady: report.production_ready === true,
    checks: report.checks.map((check) => ({
      ...check,
      scope: check.id === "tenant_isolation" ? "isolation" : check.id === "runtime_hardening" ? "docker" : "runtime",
    })),
  };
}

export async function GET(request: NextRequest) {
  const auth = await resolveAccessToken(request);
  if (!auth) return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  if (!isStaffOrSuperAdmin(auth)) return forbiddenResponse("Admin access required.");

  const isolation = checkLandlordIsolationIntegrity();
  const benchmark = await getSecurityBenchmark(auth.accessToken, isolation);
  if (!benchmark) {
    return NextResponse.json({ detail: "The backend security audit is unavailable." }, { status: 502 });
  }
  const landlords = getStore().landlords.map((l) => ({
    landlord_id: l.landlord_id,
    landlord_name: l.landlord_name,
    whatsapp_phone_number: l.whatsapp_phone_number,
    whatsapp_phone_number_id: l.whatsapp_phone_number_id,
    channel_id: l.channel_id,
    key_fingerprint: `${l.fortpesa_api_key_fingerprint.slice(0, 12)}…`,
    status: l.status,
    environment: l.environment,
  }));

  return NextResponse.json({ benchmark, isolation, landlords }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) return csrfRejectedResponse();
  const rl = checkRateLimit(clientKeyFromRequest(request, "admin-security"), 20, 60_000);
  if (!rl.allowed) return rateLimitedResponse(rl.retryAfterSec);

  const auth = await resolveAccessToken(request);
  if (!auth) return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  if (!isStaffOrSuperAdmin(auth)) return forbiddenResponse("Admin access required.");

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || body.action !== "bind_credentials") {
    return NextResponse.json({ detail: "Invalid action." }, { status: 400 });
  }

  const res = bindLandlordIsolationCredentials({
    landlordId: String(body.landlordId ?? ""),
    whatsappPhone: String(body.whatsappPhone ?? ""),
    whatsappPhoneNumberId: String(body.whatsappPhoneNumberId ?? ""),
    channelId: Number(body.channelId ?? 0),
    fortpesaApiKey: typeof body.fortpesaApiKey === "string" ? body.fortpesaApiKey : undefined,
    actor: auth.user?.username ?? "admin",
  });

  if (!res.ok) {
    return NextResponse.json({ detail: res.error }, { status: res.status });
  }

  const isolation = checkLandlordIsolationIntegrity();
  const benchmark = await getSecurityBenchmark(auth.accessToken, isolation);
  if (!benchmark) {
    return NextResponse.json({ detail: "The backend security audit is unavailable." }, { status: 502 });
  }
  return NextResponse.json({
    ok: true,
    benchmark,
    isolation,
  }, { headers: { "Cache-Control": "no-store" } });
}
