import { NextRequest, NextResponse } from "next/server";
import { resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import { initiateFortPesaCharge } from "@/lib/mock-backend";
import {
  checkRateLimit,
  clientKeyFromRequest,
  csrfRejectedResponse,
  rateLimitedResponse,
  verifySameOrigin,
} from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) return csrfRejectedResponse();
  const rl = checkRateLimit(clientKeyFromRequest(request, "fortpesa-init"), 20, 60_000);
  if (!rl.allowed) return rateLimitedResponse(rl.retryAfterSec);

  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ detail: "Invalid request body." }, { status: 400 });
  }

  const kind = body.kind === "fee" ? "fee" : "rent";
  const method = body.method === "card" ? "card" : "stk";
  const invoiceId = String(body.invoiceId ?? "");
  const phone = typeof body.phone === "string" ? body.phone : undefined;

  if (!invoiceId) {
    return NextResponse.json({ detail: "invoiceId is required." }, { status: 400 });
  }

  const result = initiateFortPesaCharge({
    kind,
    invoiceId,
    method,
    phone,
    actor: "landlord",
  });
  if (!result.ok) {
    return NextResponse.json({ detail: result.error }, { status: 400 });
  }
  return NextResponse.json(result, { status: 202 });
}
