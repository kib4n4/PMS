import { NextRequest, NextResponse } from "next/server";
import { isLandlordOrAdmin, resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import { getStore, offboardTenantViaWorkflow, onboardTenantViaWorkflow, type UnitType } from "@/lib/mock-backend";
import {
  checkRateLimit,
  clientKeyFromRequest,
  csrfRejectedResponse,
  forbiddenResponse,
  rateLimitedResponse,
  verifySameOrigin,
} from "@/lib/security";

const VALID_UNIT_TYPES: UnitType[] = [
  "single_room",
  "bedsitter",
  "studio",
  "one_bedroom",
  "two_bedroom",
  "three_bedroom",
  "house",
  "commercial",
];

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
    properties: store.properties,
    leases: store.leases,
    tickets: store.tickets,
    invoices: store.invoices,
    retainedUsers: store.users.filter((u) => u.retained_after_offboard),
  });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) return csrfRejectedResponse();
  const rl = checkRateLimit(clientKeyFromRequest(request, "landlord-ops"), 40, 60_000);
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

  switch (body.action) {
    case "add_property": {
      const name = String(body.name ?? "").trim();
      const address = String(body.address ?? "").trim();
      if (!name || !address) return NextResponse.json({ detail: "Property name and address are required." }, { status: 400 });
      const prop = {
        id: `prop-${Date.now()}`,
        name,
        address,
        image_url: "/images/property_kilimani_heights_1798540828379.jpg",
        landlord_id: "usr-landlord-01",
        landlord_name: "Wanjiku Mwangi",
        units: [],
        created_at: new Date().toISOString(),
      };
      store.properties.push(prop);
      store.auditLogs.unshift({ id: `aud-${Date.now()}`, action: "property_created", actor: "landlord", target_object_type: "Property", target_object_id: prop.id, reason: `Added property ${name}`, created_at: new Date().toISOString() });
      return NextResponse.json({ ok: true, property: prop });
    }

    case "add_unit": {
      const propertyId = String(body.propertyId ?? "");
      const label = String(body.label ?? "").trim().toUpperCase();
      const monthlyRent = Number(body.monthlyRent ?? 0);
      const rawType = String(body.unitType ?? "one_bedroom") as UnitType;
      const unitType: UnitType = VALID_UNIT_TYPES.includes(rawType) ? rawType : "one_bedroom";
      const prop = store.properties.find((p) => p.id === propertyId);
      if (!prop || !label || monthlyRent <= 0) return NextResponse.json({ detail: "Property, unit label, and positive rent required." }, { status: 400 });
      const unit = { id: `u-${Date.now()}`, label, unit_type: unitType, status: "vacant" as const, monthly_rent: monthlyRent, vacant_days: 1 };
      prop.units.push(unit);
      store.auditLogs.unshift({ id: `aud-${Date.now()}`, action: "unit_created", actor: auth.user?.username ?? "landlord", target_object_type: "Unit", target_object_id: label, reason: `Added ${unitType} unit ${label} to ${prop.name}`, created_at: new Date().toISOString() });
      return NextResponse.json({ ok: true, unit });
    }

    case "onboard_tenant": {
      const res = onboardTenantViaWorkflow({
        name: String(body.name ?? ""),
        phone: String(body.phone ?? ""),
        propertyName: String(body.propertyName ?? ""),
        unitLabel: String(body.unitLabel ?? ""),
        rent: Number(body.rent ?? 0),
        startDate: String(body.startDate ?? "2027-01-01"),
        endDate: String(body.endDate ?? "2027-12-31"),
        actor: "landlord",
      });
      if (!res.ok) return NextResponse.json({ detail: res.error }, { status: 400 });
      return NextResponse.json(res);
    }

    case "offboard_tenant": {
      const res = offboardTenantViaWorkflow(String(body.identifier ?? ""), "landlord");
      if (!res.ok) return NextResponse.json({ detail: res.error }, { status: 400 });
      return NextResponse.json(res);
    }

    case "resolve_ticket": {
      const ticketId = String(body.ticketId ?? "");
      const t = store.tickets.find((x) => x.id === ticketId);
      if (!t) return NextResponse.json({ detail: "Ticket not found." }, { status: 404 });
      t.status = "resolved";
      t.resolved_at = new Date().toISOString();
      store.auditLogs.unshift({ id: `aud-${Date.now()}`, action: "ticket_resolved", actor: "landlord", target_object_type: "MaintenanceTicket", target_object_id: t.id, reason: `Resolved ${t.unit_label} ${t.category} ticket`, created_at: new Date().toISOString() });
      return NextResponse.json({ ok: true, ticket: t });
    }

    case "send_whatsapp_reminder": {
      const invoiceId = String(body.invoiceId ?? "");
      const inv = store.invoices.find((i) => i.id === invoiceId);
      if (!inv) return NextResponse.json({ detail: "Invoice not found." }, { status: 404 });
      store.whatsappTenant.push({
        id: `wa-rem-${Date.now()}`,
        direction: "outbound",
        text: `Rent Reminder: Invoice ${inv.reference} for ${inv.property_name} Unit ${inv.unit_label} has a balance of KES ${(inv.amount_due - inv.amount_paid).toLocaleString()}.\nReply "3" for FortPesa STK Push or "4" for Card payment.`,
        timestamp: new Date().toISOString(),
        meta: { kind: "pdf_link", pdfUrl: `/api/billing/invoices/${inv.id}/pdf`, pdfLabel: `View Invoice ${inv.reference}.pdf` },
      });
      store.auditLogs.unshift({ id: `aud-${Date.now()}`, action: "whatsapp_reminder_sent", actor: "landlord", target_object_type: "Invoice", target_object_id: inv.reference, reason: `Sent WhatsApp arrears reminder to ${inv.tenant_name}`, created_at: new Date().toISOString() });
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ detail: "Unknown operation." }, { status: 400 });
  }
}
