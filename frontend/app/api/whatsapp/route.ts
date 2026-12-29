import { NextRequest, NextResponse } from "next/server";
import { resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import { getStore, handleWhatsAppMessage } from "@/lib/mock-backend";
import {
  checkRateLimit,
  clientKeyFromRequest,
  csrfRejectedResponse,
  rateLimitedResponse,
  verifySameOrigin,
} from "@/lib/security";

export async function GET(request: NextRequest) {
  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  const store = getStore();
  return NextResponse.json({
    tenantThread: store.whatsappTenant,
    landlordThread: store.whatsappLandlord,
  });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) return csrfRejectedResponse();
  const rl = checkRateLimit(clientKeyFromRequest(request, "whatsapp"), 40, 60_000);
  if (!rl.allowed) return rateLimitedResponse(rl.retryAfterSec);

  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const role = body?.role === "landlord" ? "landlord" : "tenant";
  const text = String(body?.text ?? "").trim();
  if (!text) {
    return NextResponse.json({ detail: "Message text is required." }, { status: 400 });
  }

  const messages = handleWhatsAppMessage(role, text, role);
  return NextResponse.json({ ok: true, role, messages });
}
