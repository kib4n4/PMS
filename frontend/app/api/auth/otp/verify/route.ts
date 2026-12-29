import { NextRequest, NextResponse } from "next/server";
import { backendFetch } from "@/lib/backend";
import { setAuthCookies } from "@/lib/auth-cookies";
import {
  checkRateLimit,
  clientKeyFromRequest,
  csrfRejectedResponse,
  rateLimitedResponse,
  verifySameOrigin,
} from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) return csrfRejectedResponse();
  const rl = checkRateLimit(clientKeyFromRequest(request, "otp-verify"), 8, 60_000);
  if (!rl.allowed) return rateLimitedResponse(rl.retryAfterSec);

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ detail: "Invalid request body." }, { status: 400 });
  }

  const backendResponse = await backendFetch("/api/auth/otp/verify/", {
    method: "POST",
    body: JSON.stringify(body),
  });
  const data = await backendResponse.json().catch(() => ({}));

  if (!backendResponse.ok) {
    return NextResponse.json(data, { status: backendResponse.status });
  }

  const response = NextResponse.json({ user: data.user });
  setAuthCookies(response, data.access, data.refresh);
  return response;
}
