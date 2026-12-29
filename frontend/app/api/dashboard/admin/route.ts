import { NextRequest, NextResponse } from "next/server";
import { setAuthCookies } from "@/lib/auth-cookies";
import { isStaffOrSuperAdmin, resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import { buildAdminOverview } from "@/lib/mock-backend";
import { forbiddenResponse } from "@/lib/security";

export async function GET(request: NextRequest) {
  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  if (!isStaffOrSuperAdmin(auth)) {
    return forbiddenResponse("Admin access required.");
  }

  const response = NextResponse.json(buildAdminOverview());
  if (auth.refreshedTokens) {
    setAuthCookies(response, auth.refreshedTokens.access, auth.refreshedTokens.refresh);
  }
  return response;
}
