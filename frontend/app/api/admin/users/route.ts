import { NextRequest, NextResponse } from "next/server";
import { isStaffOrSuperAdmin, resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import { getStore } from "@/lib/mock-backend";
import { forbiddenResponse } from "@/lib/security";

export async function GET(request: NextRequest) {
  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  if (!isStaffOrSuperAdmin(auth)) {
    return forbiddenResponse("Only admins may access the user directory.");
  }
  const store = getStore();
  return NextResponse.json({
    users: store.users.map((u) => {
      const activeLease = store.leases.find((l) => l.tenant_user_id === u.id && l.status === "active");
      const terminatedLeases = store.leases.filter((l) => l.tenant_user_id === u.id && l.status === "terminated");
      return {
        ...u,
        activeLease: activeLease ? `${activeLease.property_name} · ${activeLease.unit_label}` : null,
        terminatedLeaseCount: terminatedLeases.length,
      };
    }),
  });
}
