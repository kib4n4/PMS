import { NextRequest, NextResponse } from "next/server";
import { isStaffOrSuperAdmin, resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import {
  buildAdminOverview,
  getStore,
  initiateFortPesaCharge,
  confirmFortPesaCharge,
  type OnboardingStatus,
  type Role,
} from "@/lib/mock-backend";
import {
  checkRateLimit,
  clientKeyFromRequest,
  csrfRejectedResponse,
  forbiddenResponse,
  rateLimitedResponse,
  verifySameOrigin,
} from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) return csrfRejectedResponse();
  const rl = checkRateLimit(clientKeyFromRequest(request, "admin-actions"), 30, 60_000);
  if (!rl.allowed) return rateLimitedResponse(rl.retryAfterSec);

  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  if (!isStaffOrSuperAdmin(auth)) {
    return forbiddenResponse("Only admins may perform platform actions.");
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") {
    return NextResponse.json({ detail: "Invalid action payload." }, { status: 400 });
  }

  const store = getStore();
  const actor = auth.user?.username ?? "admin";
  const addAudit = (action: string, targetType: string, targetId: string, reason: string) => {
    store.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      action,
      actor,
      target_object_type: targetType,
      target_object_id: targetId,
      reason,
      created_at: new Date().toISOString(),
    });
  };

  switch (body.action) {
    case "set_landlord_status": {
      const landlordId = String(body.landlordId ?? "");
      const status = String(body.status ?? "") as OnboardingStatus;
      const valid: OnboardingStatus[] = ["pending", "sandbox_testing", "awaiting_channel_approval", "live", "suspended"];
      const ll = store.landlords.find((l) => l.landlord_id === landlordId);
      if (!ll || !valid.includes(status)) {
        return NextResponse.json({ detail: "Landlord or status invalid." }, { status: 400 });
      }
      ll.status = status;
      if (status === "live") ll.environment = "live";
      ll.updated_at = new Date().toISOString();
      addAudit(`fortpesa_channel_${status}`, "LandlordFortPesaCredential", `ch-${ll.channel_id}`, `Admin set ${ll.landlord_name} status to ${status}`);
      return NextResponse.json({ ok: true, overview: buildAdminOverview() });
    }

    case "toggle_landlord_method": {
      const landlordId = String(body.landlordId ?? "");
      const method = String(body.method ?? "");
      const ll = store.landlords.find((l) => l.landlord_id === landlordId);
      if (!ll) return NextResponse.json({ detail: "Landlord not found." }, { status: 404 });
      if (method === "stk") ll.stk_enabled = !ll.stk_enabled;
      if (method === "card") ll.card_enabled = !ll.card_enabled;
      ll.updated_at = new Date().toISOString();
      addAudit("fortpesa_method_toggled", "LandlordFortPesaCredential", `ch-${ll.channel_id}`, `Toggled ${method.toUpperCase()} for ${ll.landlord_name}`);
      return NextResponse.json({ ok: true, overview: buildAdminOverview() });
    }

    case "collect_fee_fortpesa": {
      const feeId = String(body.feeId ?? "");
      const method = body.method === "card" ? "card" : "stk";
      const initRes = initiateFortPesaCharge({ kind: "fee", invoiceId: feeId, method, actor });
      if (!initRes.ok) return NextResponse.json({ detail: initRes.error }, { status: 400 });
      const confRes = confirmFortPesaCharge(initRes.tx_uuid, actor);
      if (!confRes.ok) return NextResponse.json({ detail: confRes.error }, { status: 400 });
      return NextResponse.json({ ok: true, tx_uuid: initRes.tx_uuid, overview: buildAdminOverview() });
    }

    case "toggle_user_active": {
      const userId = String(body.userId ?? "");
      const u = store.users.find((x) => x.id === userId);
      if (!u) return NextResponse.json({ detail: "User not found." }, { status: 404 });
      u.active = !u.active;
      addAudit(u.active ? "user_reactivated" : "user_suspended", "User", u.username, `Admin toggled active status for ${u.username}`);
      return NextResponse.json({ ok: true, users: store.users });
    }

    case "change_user_role": {
      const userId = String(body.userId ?? "");
      const role = String(body.role ?? "") as Role;
      const validRoles: Role[] = ["admin", "landlord", "tenant", "reseller", "investor", "caretaker"];
      const u = store.users.find((x) => x.id === userId);
      if (!u || !validRoles.includes(role)) return NextResponse.json({ detail: "Invalid user or role." }, { status: 400 });
      u.role = role;
      addAudit("user_role_updated", "User", u.username, `Updated role to ${role}`);
      return NextResponse.json({ ok: true, users: store.users });
    }

    case "file_kra_return": {
      const returnId = String(body.returnId ?? "");
      const ret = store.kraReturns.find((r) => r.id === returnId);
      if (!ret) return NextResponse.json({ detail: "KRA return not found." }, { status: 404 });
      if (!ret.kra_pin) return NextResponse.json({ detail: "Configure KRA PIN before filing." }, { status: 400 });
      ret.status = "accepted";
      ret.kra_reference = `KRA-MRI-${new Date().toISOString().slice(0, 7).replace("-", "")}-${Math.floor(1000 + Math.random() * 8999)}`;
      ret.submitted_at = new Date().toISOString();
      addAudit("kra_mri_return_accepted", "RentalIncomeReturn", ret.kra_reference, `Filed MRI 7.5% return (KES ${ret.tax_due.toLocaleString()}) for ${ret.landlord_name}`);
      return NextResponse.json({ ok: true, kraReturn: ret, overview: buildAdminOverview() });
    }

    default:
      return NextResponse.json({ detail: "Unknown admin action." }, { status: 400 });
  }
}
