import { NextRequest, NextResponse } from "next/server";
import { isStaffOrSuperAdmin, resolveAccessToken } from "@/lib/authenticated-backend-fetch";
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

export async function GET(request: NextRequest) {
  const auth = await resolveAccessToken(request);
  if (!auth) return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  if (!isStaffOrSuperAdmin(auth)) return forbiddenResponse("Admin access required.");

  const isolation = checkLandlordIsolationIntegrity();
  const benchmark = evaluateAppSecurityBenchmark({ ok: isolation.ok, detail: isolation.detail });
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

  return NextResponse.json({ benchmark, isolation, landlords });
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
  return NextResponse.json({
    ok: true,
    benchmark: evaluateAppSecurityBenchmark({ ok: isolation.ok, detail: isolation.detail }),
    isolation,
  });
}
