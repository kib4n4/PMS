import { NextRequest, NextResponse } from "next/server";
import { isLandlordOrAdmin, resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import { getStore } from "@/lib/mock-backend";
import {
  checkRateLimit,
  clientKeyFromRequest,
  csrfRejectedResponse,
  forbiddenResponse,
  rateLimitedResponse,
  verifySameOrigin,
} from "@/lib/security";

export async function GET(request: NextRequest) {
  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  if (!isLandlordOrAdmin(auth)) {
    return forbiddenResponse("Landlord or admin access required.");
  }
  const store = getStore();
  return NextResponse.json({
    landlords: store.landlords.map((l) => ({
      landlord_id: l.landlord_id,
      landlord_name: l.landlord_name,
      kra_pin: l.kra_pin,
      kra_status: l.kra_status,
      environment: l.environment,
    })),
    returns: store.kraReturns,
  });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) return csrfRejectedResponse();
  const rl = checkRateLimit(clientKeyFromRequest(request, "kra-returns"), 20, 60_000);
  if (!rl.allowed) return rateLimitedResponse(rl.retryAfterSec);

  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  if (!isLandlordOrAdmin(auth)) {
    return forbiddenResponse("Landlord or admin access required.");
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") {
    return NextResponse.json({ detail: "Invalid payload." }, { status: 400 });
  }

  const store = getStore();
  if (body.action === "save_kra_pin") {
    const landlordId = String(body.landlordId ?? "");
    const kraPin = String(body.kraPin ?? "").trim().toUpperCase();
    if (!/^[AP]\d{9}[A-Z]$/.test(kraPin)) {
      return NextResponse.json({ detail: "Enter a valid KRA PIN (e.g. A014829301K)." }, { status: 400 });
    }
    const ll = store.landlords.find((l) => l.landlord_id === landlordId);
    if (!ll) return NextResponse.json({ detail: "Landlord not found." }, { status: 404 });
    ll.kra_pin = kraPin;
    ll.kra_status = "active";
    for (const r of store.kraReturns.filter((x) => x.landlord_id === landlordId)) {
      r.kra_pin = kraPin;
      if (r.status === "not_configured") r.status = "pending";
    }
    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      action: "kra_pin_configured",
      actor: "landlord",
      target_object_type: "LandlordKRACredential",
      target_object_id: landlordId,
      reason: `Configured KRA PIN ${kraPin} for ${ll.landlord_name}`,
      created_at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true, landlords: store.landlords, returns: store.kraReturns });
  }

  if (body.action === "file_return") {
    const returnId = String(body.returnId ?? "");
    const ret = store.kraReturns.find((r) => r.id === returnId);
    if (!ret) return NextResponse.json({ detail: "Return not found." }, { status: 404 });
    if (!ret.kra_pin) return NextResponse.json({ detail: "Configure a KRA PIN first." }, { status: 400 });
    ret.status = "accepted";
    ret.kra_reference = `KRA-MRI-${new Date().toISOString().slice(0, 7).replace("-", "")}-${Math.floor(1000 + Math.random() * 8999)}`;
    ret.submitted_at = new Date().toISOString();
    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      action: "kra_mri_return_accepted",
      actor: "landlord",
      target_object_type: "RentalIncomeReturn",
      target_object_id: ret.kra_reference,
      reason: `Filed MRI 7.5% return (KES ${ret.tax_due.toLocaleString()}) for ${ret.landlord_name}`,
      created_at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true, returns: store.kraReturns });
  }

  return NextResponse.json({ detail: "Unknown action." }, { status: 400 });
}
