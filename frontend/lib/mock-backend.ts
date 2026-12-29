// Stateful in-memory backend implementing Makao's FortPesa-only payments
// (STK Push & Card), WhatsApp tenant & landlord workflows, KRA MRI returns,
// standardized invoice/receipt PDFs, RBAC, and rich admin console metrics.
// Used automatically when BACKEND_API_URL is unset.

import { generateStandardDocumentPdf, type StandardDocumentData } from "@/lib/pdf-generator";
import { hmacSha256Hex, timingSafeEqualStr } from "@/lib/security";

export type Role = "admin" | "landlord" | "tenant" | "reseller" | "investor" | "caretaker";
export type PaymentMethod = "stk" | "card";
export type OnboardingStatus = "pending" | "sandbox_testing" | "awaiting_channel_approval" | "live" | "suspended";
export type UnitType =
  | "single_room"
  | "bedsitter"
  | "studio"
  | "one_bedroom"
  | "two_bedroom"
  | "three_bedroom"
  | "house"
  | "commercial";

export const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  single_room: "Single Room",
  bedsitter: "Bedsitter",
  studio: "Studio",
  one_bedroom: "1 Bedroom",
  two_bedroom: "2 Bedroom",
  three_bedroom: "3 Bedroom",
  house: "House / Villa",
  commercial: "Shop / Commercial",
};

export interface MockUser {
  id: string;
  username: string;
  phone_number: string;
  role: Role;
  is_phone_verified: boolean;
  is_super_admin: boolean;
  first_name: string;
  last_name: string;
  active: boolean;
  created_at: string;
  retained_after_offboard?: boolean;
}

export interface MockUnit {
  id: string;
  label: string;
  unit_type: UnitType;
  status: "vacant" | "occupied" | "maintenance";
  monthly_rent: number;
  vacant_days: number;
}

export interface MockProperty {
  id: string;
  name: string;
  address: string;
  image_url: string;
  landlord_id: string;
  landlord_name: string;
  units: MockUnit[];
  created_at: string;
}

export interface MockLease {
  id: string;
  property_id: string;
  property_name: string;
  unit_id: string;
  unit_label: string;
  tenant_user_id: string;
  tenant_name: string;
  tenant_phone: string;
  rent_amount: number;
  start_date: string;
  end_date: string;
  status: "active" | "terminated";
}

export interface MockInvoice {
  id: string;
  reference: string;
  lease_id: string;
  landlord_id: string;
  landlord_name: string;
  tenant_user_id: string;
  tenant_name: string;
  tenant_phone: string;
  property_name: string;
  unit_label: string;
  period_start: string;
  period_end: string;
  amount_due: number;
  amount_paid: number;
  due_date: string;
  days_overdue: number;
  status: "open" | "partial" | "paid" | "overdue";
  created_at: string;
}

export interface MockPayment {
  id: string;
  invoice_id: string;
  invoice_reference: string;
  landlord_id: string;
  landlord_name: string;
  tenant_name: string;
  tenant_phone: string;
  property_name: string;
  unit_label: string;
  amount: string;
  platform_fee_amount: string;
  payment_method: PaymentMethod;
  mpesa_transaction_id: string;
  fortpesa_tx_uuid: string;
  received_at: string;
  reconciled: boolean;
}

export interface MockFeeInvoice {
  id: string;
  reference: string;
  landlord_id: string;
  landlord_name: string;
  period: string;
  total_amount: number;
  status: "open" | "paid" | "overdue";
  payment_method?: PaymentMethod;
  fortpesa_tx_uuid: string;
  created_at: string;
}

export interface MockLandlordFortPesa {
  landlord_id: string;
  landlord_name: string;
  email: string;
  phone_number: string;
  whatsapp_phone_number: string;
  whatsapp_phone_number_id: string;
  channel_id: number;
  fortpesa_api_key_fingerprint: string;
  environment: "sandbox" | "live";
  stk_enabled: boolean;
  card_enabled: boolean;
  wallet_balance_kes: number;
  kra_pin: string;
  kra_status: "active" | "pending" | "not_configured";
  status: OnboardingStatus;
  updated_at: string;
}

export interface MockKraReturn {
  id: string;
  landlord_id: string;
  landlord_name: string;
  kra_pin: string;
  period: string;
  period_start: string;
  period_end: string;
  gross_rental_income: number;
  tax_rate: number;
  tax_due: number;
  status: "pending" | "submitted" | "accepted" | "rejected" | "not_configured";
  kra_reference: string;
  submitted_at: string | null;
}

export interface MockTicket {
  id: string;
  unit_label: string;
  property_name: string;
  tenant_name: string;
  category: string;
  description: string;
  status: "open" | "assigned" | "in_progress" | "resolved";
  caretaker_name: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface MockAuditEntry {
  id: string;
  action: string;
  actor: string | null;
  target_object_type: string;
  target_object_id: string;
  reason: string;
  created_at: string;
}

export interface WhatsAppMessageItem {
  id: string;
  direction: "inbound" | "outbound";
  text: string;
  timestamp: string;
  meta?: {
    kind?: "stk_prompt" | "card_link" | "pdf_link" | "onboarding_result";
    invoiceId?: string;
    invoiceRef?: string;
    amount?: number;
    txUuid?: string;
    checkoutUrl?: string;
    pdfUrl?: string;
    pdfLabel?: string;
    paid?: boolean;
  };
}

interface PendingFortPesaTx {
  tx_uuid: string;
  kind: "rent" | "fee";
  invoice_id: string;
  method: PaymentMethod;
  amount: number;
  phone: string;
  status: "pending" | "confirmed" | "failed";
  checkout_url?: string;
  created_at: string;
}

interface MockStore {
  users: MockUser[];
  properties: MockProperty[];
  leases: MockLease[];
  invoices: MockInvoice[];
  payments: MockPayment[];
  feeInvoices: MockFeeInvoice[];
  landlords: MockLandlordFortPesa[];
  kraReturns: MockKraReturn[];
  tickets: MockTicket[];
  auditLogs: MockAuditEntry[];
  pendingTxs: Map<string, PendingFortPesaTx>;
  whatsappTenant: WhatsAppMessageItem[];
  whatsappLandlord: WhatsAppMessageItem[];
  pendingOtps: Map<string, string>;
  revokedRefreshTokens: Set<string>;
}

function monthsAgoIso(monthsAgo: number, day = 5): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, day, 9, 30, 0)).toISOString();
}

function hoursAgoIso(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
}

function currentMonthPeriod(): { label: string; start: string; end: string } {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const start = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
  const label = now.toLocaleString("en-US", { month: "long", year: "numeric" });
  return { label, start, end };
}

function createInitialStore(): MockStore {
  const period = currentMonthPeriod();

  const users: MockUser[] = [
    { id: "usr-admin-01", username: "admin", phone_number: "+254700000001", role: "admin", is_phone_verified: true, is_super_admin: true, first_name: "Amani", last_name: "Kariuki", active: true, created_at: monthsAgoIso(18, 1) },
    { id: "usr-landlord-01", username: "landlord", phone_number: "+254700000002", role: "landlord", is_phone_verified: true, is_super_admin: false, first_name: "Wanjiku", last_name: "Mwangi", active: true, created_at: monthsAgoIso(14, 2) },
    { id: "usr-landlord-02", username: "parklands", phone_number: "+254711000102", role: "landlord", is_phone_verified: true, is_super_admin: false, first_name: "Kamau", last_name: "Ndegwa", active: true, created_at: monthsAgoIso(10, 4) },
    { id: "usr-landlord-03", username: "runda", phone_number: "+254711000103", role: "landlord", is_phone_verified: true, is_super_admin: false, first_name: "Zainab", last_name: "Hassan", active: true, created_at: monthsAgoIso(6, 11) },
    { id: "usr-reseller-01", username: "reseller", phone_number: "+254700000003", role: "reseller", is_phone_verified: true, is_super_admin: false, first_name: "Brian", last_name: "Otieno", active: true, created_at: monthsAgoIso(12, 3) },
    { id: "usr-investor-01", username: "investor", phone_number: "+254700000004", role: "investor", is_phone_verified: true, is_super_admin: false, first_name: "Grace", last_name: "Wambui", active: true, created_at: monthsAgoIso(12, 10) },
    { id: "usr-caretaker-01", username: "caretaker", phone_number: "+254700000005", role: "caretaker", is_phone_verified: true, is_super_admin: false, first_name: "David", last_name: "Njoroge", active: true, created_at: monthsAgoIso(11, 5) },
    { id: "usr-tenant-01", username: "tenant", phone_number: "+254700000006", role: "tenant", is_phone_verified: true, is_super_admin: false, first_name: "Faith", last_name: "Mutua", active: true, created_at: monthsAgoIso(10, 1) },
    { id: "usr-tenant-02", username: "samuel.kiprop", phone_number: "+254722100201", role: "tenant", is_phone_verified: true, is_super_admin: false, first_name: "Samuel", last_name: "Kiprop", active: true, created_at: monthsAgoIso(9, 1) },
    { id: "usr-tenant-03", username: "esther.achieng", phone_number: "+254722100202", role: "tenant", is_phone_verified: true, is_super_admin: false, first_name: "Esther", last_name: "Achieng", active: true, created_at: monthsAgoIso(8, 1) },
    { id: "usr-tenant-04", username: "peter.kamau", phone_number: "+254722100203", role: "tenant", is_phone_verified: true, is_super_admin: false, first_name: "Peter", last_name: "Kamau", active: true, created_at: monthsAgoIso(7, 1) },
    { id: "usr-tenant-05", username: "mercy.njeri", phone_number: "+254722100204", role: "tenant", is_phone_verified: true, is_super_admin: false, first_name: "Mercy", last_name: "Njeri", active: true, created_at: monthsAgoIso(13, 1), retained_after_offboard: true },
  ];

  const landlords: MockLandlordFortPesa[] = [
    {
      landlord_id: "usr-landlord-01",
      landlord_name: "Wanjiku Mwangi",
      email: "wanjiku@makao.co.ke",
      phone_number: "+254700000002",
      whatsapp_phone_number: "+254790100001",
      whatsapp_phone_number_id: "wa-pnid-100001",
      channel_id: 4012,
      fortpesa_api_key_fingerprint: hmacSha256Hex("fp-slot-4012-ll01"),
      environment: "live",
      stk_enabled: true,
      card_enabled: true,
      wallet_balance_kes: 18450,
      kra_pin: "A014829301K",
      kra_status: "active",
      status: "live",
      updated_at: hoursAgoIso(18),
    },
    {
      landlord_id: "usr-landlord-02",
      landlord_name: "Parklands Estates Ltd",
      email: "finance@parklandsestates.co.ke",
      phone_number: "+254711000102",
      whatsapp_phone_number: "+254790100002",
      whatsapp_phone_number_id: "wa-pnid-100002",
      channel_id: 4058,
      fortpesa_api_key_fingerprint: hmacSha256Hex("fp-slot-4058-ll02"),
      environment: "sandbox",
      stk_enabled: true,
      card_enabled: true,
      wallet_balance_kes: 6200,
      kra_pin: "P051928374M",
      kra_status: "active",
      status: "awaiting_channel_approval",
      updated_at: hoursAgoIso(8),
    },
    {
      landlord_id: "usr-landlord-03",
      landlord_name: "Runda Residences",
      email: "ops@rundaresidences.co.ke",
      phone_number: "+254711000103",
      whatsapp_phone_number: "+254790100003",
      whatsapp_phone_number_id: "wa-pnid-100003",
      channel_id: 4091,
      fortpesa_api_key_fingerprint: hmacSha256Hex("fp-slot-4091-ll03"),
      environment: "sandbox",
      stk_enabled: true,
      card_enabled: false,
      wallet_balance_kes: 2100,
      kra_pin: "",
      kra_status: "not_configured",
      status: "sandbox_testing",
      updated_at: hoursAgoIso(24),
    },
    {
      landlord_id: "ll-04",
      landlord_name: "Kasarani Court Holdings",
      email: "admin@kasaranicourt.co.ke",
      phone_number: "+254722889900",
      whatsapp_phone_number: "+254790100004",
      whatsapp_phone_number_id: "wa-pnid-100004",
      channel_id: 4104,
      fortpesa_api_key_fingerprint: hmacSha256Hex("fp-slot-4104-ll04"),
      environment: "sandbox",
      stk_enabled: true,
      card_enabled: true,
      wallet_balance_kes: 3500,
      kra_pin: "A098761234Z",
      kra_status: "pending",
      status: "pending",
      updated_at: hoursAgoIso(62),
    },
  ];

  const properties: MockProperty[] = [
    {
      id: "prop-004",
      name: "Kasarani Court",
      address: "Seasons Rd, Kasarani, Nairobi",
      image_url: "/images/property_kasarani_bedsitters_1798542059253.jpg",
      landlord_id: "usr-landlord-01",
      landlord_name: "Wanjiku Mwangi",
      created_at: monthsAgoIso(16, 1),
      units: [
        { id: "u-401", label: "BS1", unit_type: "bedsitter", status: "occupied", monthly_rent: 8500, vacant_days: 0 },
        { id: "u-402", label: "BS2", unit_type: "bedsitter", status: "occupied", monthly_rent: 8500, vacant_days: 0 },
        { id: "u-403", label: "BS3", unit_type: "bedsitter", status: "vacant", monthly_rent: 9000, vacant_days: 6 },
        { id: "u-404", label: "ST1", unit_type: "studio", status: "occupied", monthly_rent: 12000, vacant_days: 0 },
        { id: "u-405", label: "SR1", unit_type: "single_room", status: "occupied", monthly_rent: 5500, vacant_days: 0 },
      ],
    },
    {
      id: "prop-005",
      name: "Roysambu Terrace",
      address: "Lumumba Dr, Roysambu, Nairobi",
      image_url: "/images/property_roysambu_studios_1798542059648.jpg",
      landlord_id: "usr-landlord-01",
      landlord_name: "Wanjiku Mwangi",
      created_at: monthsAgoIso(12, 8),
      units: [
        { id: "u-501", label: "ST2", unit_type: "studio", status: "occupied", monthly_rent: 14500, vacant_days: 0 },
        { id: "u-502", label: "1B1", unit_type: "one_bedroom", status: "occupied", monthly_rent: 20000, vacant_days: 0 },
        { id: "u-503", label: "1B2", unit_type: "one_bedroom", status: "occupied", monthly_rent: 22000, vacant_days: 0 },
        { id: "u-504", label: "SH1", unit_type: "commercial", status: "occupied", monthly_rent: 18000, vacant_days: 0 },
      ],
    },
    {
      id: "prop-006",
      name: "South B Flats",
      address: "Mukoma Rd, South B, Nairobi",
      image_url: "/images/property_southb_flats_1798542060160.jpg",
      landlord_id: "usr-landlord-01",
      landlord_name: "Wanjiku Mwangi",
      created_at: monthsAgoIso(10, 14),
      units: [
        { id: "u-601", label: "1B3", unit_type: "one_bedroom", status: "occupied", monthly_rent: 25000, vacant_days: 0 },
        { id: "u-602", label: "2B1", unit_type: "two_bedroom", status: "occupied", monthly_rent: 36000, vacant_days: 0 },
        { id: "u-603", label: "2B2", unit_type: "two_bedroom", status: "vacant", monthly_rent: 38000, vacant_days: 11 },
      ],
    },
    {
      id: "prop-001",
      name: "Kilimani Heights",
      address: "Argwings Kodhek Rd, Nairobi",
      image_url: "/images/property_kilimani_heights_1798540828379.jpg",
      landlord_id: "usr-landlord-01",
      landlord_name: "Wanjiku Mwangi",
      created_at: monthsAgoIso(14, 1),
      units: [
        { id: "u-101", label: "A1", unit_type: "two_bedroom", status: "occupied", monthly_rent: 45000, vacant_days: 0 },
        { id: "u-102", label: "A2", unit_type: "two_bedroom", status: "occupied", monthly_rent: 45000, vacant_days: 0 },
        { id: "u-103", label: "A3", unit_type: "one_bedroom", status: "occupied", monthly_rent: 48000, vacant_days: 0 },
        { id: "u-104", label: "A4", unit_type: "one_bedroom", status: "vacant", monthly_rent: 48000, vacant_days: 14 },
        { id: "u-105", label: "B1", unit_type: "two_bedroom", status: "occupied", monthly_rent: 52000, vacant_days: 0 },
        { id: "u-106", label: "B2", unit_type: "three_bedroom", status: "maintenance", monthly_rent: 52000, vacant_days: 9 },
      ],
    },
    {
      id: "prop-002",
      name: "Westlands Court",
      address: "Waiyaki Way, Nairobi",
      image_url: "/images/property_westlands_court_1798540828525.jpg",
      landlord_id: "usr-landlord-01",
      landlord_name: "Wanjiku Mwangi",
      created_at: monthsAgoIso(9, 12),
      units: [
        { id: "u-201", label: "C1", unit_type: "two_bedroom", status: "occupied", monthly_rent: 65000, vacant_days: 0 },
        { id: "u-202", label: "C2", unit_type: "two_bedroom", status: "occupied", monthly_rent: 65000, vacant_days: 0 },
        { id: "u-203", label: "C3", unit_type: "three_bedroom", status: "vacant", monthly_rent: 68000, vacant_days: 22 },
        { id: "u-204", label: "C4", unit_type: "studio", status: "occupied", monthly_rent: 32000, vacant_days: 0 },
      ],
    },
    {
      id: "prop-003",
      name: "Lavington Villas",
      address: "James Gichuru Rd, Nairobi",
      image_url: "/images/property_lavington_villas_1798540828602.jpg",
      landlord_id: "usr-landlord-01",
      landlord_name: "Wanjiku Mwangi",
      created_at: monthsAgoIso(6, 20),
      units: [
        { id: "u-301", label: "V1", unit_type: "house", status: "occupied", monthly_rent: 95000, vacant_days: 0 },
        { id: "u-302", label: "V2", unit_type: "house", status: "occupied", monthly_rent: 95000, vacant_days: 0 },
        { id: "u-303", label: "V3", unit_type: "house", status: "maintenance", monthly_rent: 95000, vacant_days: 6 },
        { id: "u-304", label: "V4", unit_type: "three_bedroom", status: "occupied", monthly_rent: 98000, vacant_days: 0 },
      ],
    },
  ];

  const leases: MockLease[] = [
    { id: "ls-01", property_id: "prop-001", property_name: "Kilimani Heights", unit_id: "u-101", unit_label: "A1", tenant_user_id: "usr-tenant-01", tenant_name: "Faith Mutua", tenant_phone: "+254700000006", rent_amount: 45000, start_date: "2026-01-01", end_date: "2027-01-01", status: "active" },
    { id: "ls-02", property_id: "prop-001", property_name: "Kilimani Heights", unit_id: "u-102", unit_label: "A2", tenant_user_id: "usr-tenant-02", tenant_name: "Samuel Kiprop", tenant_phone: "+254722100201", rent_amount: 45000, start_date: "2026-02-01", end_date: "2027-02-01", status: "active" },
    { id: "ls-03", property_id: "prop-002", property_name: "Westlands Court", unit_id: "u-201", unit_label: "C1", tenant_user_id: "usr-tenant-03", tenant_name: "Esther Achieng", tenant_phone: "+254722100202", rent_amount: 65000, start_date: "2026-03-01", end_date: "2027-03-01", status: "active" },
    { id: "ls-04", property_id: "prop-003", property_name: "Lavington Villas", unit_id: "u-301", unit_label: "V1", tenant_user_id: "usr-tenant-04", tenant_name: "Peter Kamau", tenant_phone: "+254722100203", rent_amount: 95000, start_date: "2026-04-01", end_date: "2027-04-01", status: "active" },
    { id: "ls-05", property_id: "prop-001", property_name: "Kilimani Heights", unit_id: "u-104", unit_label: "A4", tenant_user_id: "usr-tenant-05", tenant_name: "Mercy Njeri", tenant_phone: "+254722100204", rent_amount: 48000, start_date: "2025-01-01", end_date: "2026-10-31", status: "terminated" },
  ];

  const invoices: MockInvoice[] = [
    { id: "inv-01", reference: "RENTA1B2C3D4", lease_id: "ls-01", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_user_id: "usr-tenant-01", tenant_name: "Faith Mutua", tenant_phone: "+254700000006", property_name: "Kilimani Heights", unit_label: "A1", period_start: period.start, period_end: period.end, amount_due: 45000, amount_paid: 0, due_date: period.start.slice(0, 8) + "05", days_overdue: 12, status: "overdue", created_at: monthsAgoIso(0, 1) },
    { id: "inv-02", reference: "RENTE5F6A7B8", lease_id: "ls-02", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_user_id: "usr-tenant-02", tenant_name: "Samuel Kiprop", tenant_phone: "+254722100201", property_name: "Kilimani Heights", unit_label: "A2", period_start: period.start, period_end: period.end, amount_due: 45000, amount_paid: 45000, due_date: period.start.slice(0, 8) + "05", days_overdue: 0, status: "paid", created_at: monthsAgoIso(0, 1) },
    { id: "inv-03", reference: "RENTC9D0E1F2", lease_id: "ls-03", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_user_id: "usr-tenant-03", tenant_name: "Esther Achieng", tenant_phone: "+254722100202", property_name: "Westlands Court", unit_label: "C1", period_start: period.start, period_end: period.end, amount_due: 65000, amount_paid: 65000, due_date: period.start.slice(0, 8) + "05", days_overdue: 0, status: "paid", created_at: monthsAgoIso(0, 1) },
    { id: "inv-04", reference: "RENT11223344", lease_id: "ls-04", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_user_id: "usr-tenant-04", tenant_name: "Peter Kamau", tenant_phone: "+254722100203", property_name: "Lavington Villas", unit_label: "V1", period_start: period.start, period_end: period.end, amount_due: 95000, amount_paid: 40000, due_date: period.start.slice(0, 8) + "05", days_overdue: 21, status: "partial", created_at: monthsAgoIso(0, 1) },
    { id: "inv-05", reference: "RENT55667788", lease_id: "ls-01", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_user_id: "usr-tenant-01", tenant_name: "Faith Mutua", tenant_phone: "+254700000006", property_name: "Kilimani Heights", unit_label: "A1", period_start: monthsAgoIso(1, 1).slice(0, 10), period_end: monthsAgoIso(1, 28).slice(0, 10), amount_due: 45000, amount_paid: 0, due_date: monthsAgoIso(1, 5).slice(0, 10), days_overdue: 44, status: "overdue", created_at: monthsAgoIso(1, 1) },
    { id: "inv-06", reference: "RENT99AABBCC", lease_id: "ls-05", landlord_id: "usr-landlord-02", landlord_name: "Parklands Estates Ltd", tenant_user_id: "usr-tenant-05", tenant_name: "Mercy Njeri", tenant_phone: "+254722100204", property_name: "Kilimani Heights", unit_label: "A4", period_start: monthsAgoIso(2, 1).slice(0, 10), period_end: monthsAgoIso(2, 28).slice(0, 10), amount_due: 48000, amount_paid: 0, due_date: monthsAgoIso(2, 5).slice(0, 10), days_overdue: 74, status: "overdue", created_at: monthsAgoIso(2, 1) },
  ];

  const payments: MockPayment[] = [
    { id: "pay-01", invoice_id: "inv-02", invoice_reference: "RENTE5F6A7B8", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_name: "Samuel Kiprop", tenant_phone: "+254722100201", property_name: "Kilimani Heights", unit_label: "A2", amount: "45000.00", platform_fee_amount: "2250.00", payment_method: "stk", mpesa_transaction_id: "FP-STK-90124", fortpesa_tx_uuid: "fp-uuid-90124", received_at: monthsAgoIso(0, 3), reconciled: true },
    { id: "pay-02", invoice_id: "inv-03", invoice_reference: "RENTC9D0E1F2", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_name: "Esther Achieng", tenant_phone: "+254722100202", property_name: "Westlands Court", unit_label: "C1", amount: "65000.00", platform_fee_amount: "3250.00", payment_method: "card", mpesa_transaction_id: "FP-CRD-88412", fortpesa_tx_uuid: "fp-uuid-88412", received_at: monthsAgoIso(0, 4), reconciled: true },
    { id: "pay-03", invoice_id: "inv-04", invoice_reference: "RENT11223344", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_name: "Peter Kamau", tenant_phone: "+254722100203", property_name: "Lavington Villas", unit_label: "V1", amount: "40000.00", platform_fee_amount: "2000.00", payment_method: "stk", mpesa_transaction_id: "FP-STK-87901", fortpesa_tx_uuid: "fp-uuid-87901", received_at: monthsAgoIso(0, 6), reconciled: true },
    { id: "pay-04", invoice_id: "inv-02", invoice_reference: "RENTE5F6A7B8", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_name: "Samuel Kiprop", tenant_phone: "+254722100201", property_name: "Kilimani Heights", unit_label: "A2", amount: "220000.00", platform_fee_amount: "11000.00", payment_method: "stk", mpesa_transaction_id: "FP-STK-77410", fortpesa_tx_uuid: "fp-uuid-77410", received_at: monthsAgoIso(1, 5), reconciled: true },
    { id: "pay-05", invoice_id: "inv-03", invoice_reference: "RENTC9D0E1F2", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_name: "Esther Achieng", tenant_phone: "+254722100202", property_name: "Westlands Court", unit_label: "C1", amount: "245000.00", platform_fee_amount: "12250.00", payment_method: "card", mpesa_transaction_id: "FP-CRD-66320", fortpesa_tx_uuid: "fp-uuid-66320", received_at: monthsAgoIso(2, 4), reconciled: true },
    { id: "pay-06", invoice_id: "inv-04", invoice_reference: "RENT11223344", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_name: "Peter Kamau", tenant_phone: "+254722100203", property_name: "Lavington Villas", unit_label: "V1", amount: "238000.00", platform_fee_amount: "11900.00", payment_method: "stk", mpesa_transaction_id: "FP-STK-55210", fortpesa_tx_uuid: "fp-uuid-55210", received_at: monthsAgoIso(3, 5), reconciled: true },
    { id: "pay-07", invoice_id: "inv-03", invoice_reference: "RENTC9D0E1F2", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_name: "Esther Achieng", tenant_phone: "+254722100202", property_name: "Westlands Court", unit_label: "C1", amount: "198000.00", platform_fee_amount: "9900.00", payment_method: "stk", mpesa_transaction_id: "FP-STK-44108", fortpesa_tx_uuid: "fp-uuid-44108", received_at: monthsAgoIso(4, 4), reconciled: true },
    { id: "pay-08", invoice_id: "inv-02", invoice_reference: "RENTE5F6A7B8", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", tenant_name: "Samuel Kiprop", tenant_phone: "+254722100201", property_name: "Kilimani Heights", unit_label: "A2", amount: "184000.00", platform_fee_amount: "9200.00", payment_method: "card", mpesa_transaction_id: "FP-CRD-33001", fortpesa_tx_uuid: "fp-uuid-33001", received_at: monthsAgoIso(5, 6), reconciled: true },
  ];

  const feeInvoices: MockFeeInvoice[] = [
    { id: "finv-01", reference: "FEE202612A1", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", period: period.label, total_amount: 7500, status: "open", fortpesa_tx_uuid: "", created_at: monthsAgoIso(0, 5) },
    { id: "finv-02", reference: "FEE202611A1", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", period: "November 2026", total_amount: 11000, status: "paid", payment_method: "stk", fortpesa_tx_uuid: "fp-fee-1102", created_at: monthsAgoIso(1, 7) },
    { id: "finv-03", reference: "FEE202612B2", landlord_id: "usr-landlord-02", landlord_name: "Parklands Estates Ltd", period: period.label, total_amount: 14800, status: "overdue", fortpesa_tx_uuid: "", created_at: monthsAgoIso(1, 12) },
  ];

  const kraReturns: MockKraReturn[] = [
    { id: "kra-01", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", kra_pin: "A014829301K", period: period.label, period_start: period.start, period_end: period.end, gross_rental_income: 150000, tax_rate: 0.075, tax_due: 11250, status: "pending", kra_reference: "", submitted_at: null },
    { id: "kra-02", landlord_id: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", kra_pin: "A014829301K", period: "November 2026", period_start: monthsAgoIso(1, 1).slice(0, 10), period_end: monthsAgoIso(1, 30).slice(0, 10), gross_rental_income: 220000, tax_rate: 0.075, tax_due: 16500, status: "accepted", kra_reference: "KRA-MRI-202611-8841", submitted_at: monthsAgoIso(1, 18) },
    { id: "kra-03", landlord_id: "usr-landlord-02", landlord_name: "Parklands Estates Ltd", kra_pin: "P051928374M", period: period.label, period_start: period.start, period_end: period.end, gross_rental_income: 296000, tax_rate: 0.075, tax_due: 22200, status: "submitted", kra_reference: "KRA-MRI-202612-1092", submitted_at: hoursAgoIso(16) },
    { id: "kra-04", landlord_id: "usr-landlord-03", landlord_name: "Runda Residences", kra_pin: "", period: period.label, period_start: period.start, period_end: period.end, gross_rental_income: 190000, tax_rate: 0.075, tax_due: 14250, status: "not_configured", kra_reference: "", submitted_at: null },
  ];

  const tickets: MockTicket[] = [
    { id: "tkt-a1b2c3d4", unit_label: "B2", property_name: "Kilimani Heights", tenant_name: "James Mwenda", category: "Plumbing", description: "Kitchen sink trap leaking slowly under cabinet.", status: "in_progress", caretaker_name: "David Njoroge", created_at: hoursAgoIso(18), resolved_at: null },
    { id: "tkt-e5f6g7h8", unit_label: "V3", property_name: "Lavington Villas", tenant_name: "Caroline Wairimu", category: "Electrical", description: "Master bedroom breaker trips on shower load.", status: "open", caretaker_name: "David Njoroge", created_at: hoursAgoIso(36), resolved_at: null },
    { id: "tkt-i9j0k1l2", unit_label: "C4", property_name: "Westlands Court", tenant_name: "Kelvin Ochieng", category: "Locks & Security", description: "Balcony sliding latch requires alignment.", status: "assigned", caretaker_name: "David Njoroge", created_at: hoursAgoIso(52), resolved_at: null },
    { id: "tkt-m3n4o5p6", unit_label: "A1", property_name: "Kilimani Heights", tenant_name: "Faith Mutua", category: "Appliances", description: "Intercom handset volume distortion.", status: "resolved", caretaker_name: "David Njoroge", created_at: hoursAgoIso(96), resolved_at: hoursAgoIso(84) },
  ];

  const auditLogs: MockAuditEntry[] = [
    { id: "aud-01", action: "fortpesa_channel_approved", actor: "admin", target_object_type: "LandlordFortPesaCredential", target_object_id: "ch-4012", reason: "STK Push and Card checkout verified live", created_at: hoursAgoIso(3) },
    { id: "aud-02", action: "fee_invoice_paid_fortpesa", actor: "landlord", target_object_type: "FeeInvoice", target_object_id: "FEE202611A1", reason: "Settled KES 11,000 via FortPesa STK Push", created_at: hoursAgoIso(14) },
    { id: "aud-03", action: "kra_mri_return_submitted", actor: "admin", target_object_type: "RentalIncomeReturn", target_object_id: "KRA-MRI-202612-1092", reason: "Filed Parklands Estates monthly 7.5% return", created_at: hoursAgoIso(16) },
    { id: "aud-04", action: "tenant_offboarded_retained", actor: "landlord", target_object_type: "Lease", target_object_id: "ls-05", reason: "Lease terminated via WhatsApp; user Mercy Njeri retained in system", created_at: hoursAgoIso(48) },
  ];

  const whatsappTenant: WhatsAppMessageItem[] = [
    {
      id: "wa-t-1",
      direction: "outbound",
      text: "Hello Faith Mutua! Welcome to Makao (Kilimani Heights · Unit A1).\nReply with:\n1. Invoices (view & download PDF)\n2. Arrears (overdue balance)\n3. Pay Rent (FortPesa STK Push)\n4. Pay by Card (FortPesa Checkout)\n5. Latest Receipt PDF\n6. Report Issue",
      timestamp: hoursAgoIso(2),
    },
  ];

  const whatsappLandlord: WhatsAppMessageItem[] = [
    {
      id: "wa-l-1",
      direction: "outbound",
      text: "Hello Wanjiku Mwangi! Makao Landlord WhatsApp Assistant is ready.\nCommands:\n• Summary — live portfolio & FortPesa metrics\n• Arrears — list overdue units\n• Pay Fees — settle platform fee via FortPesa STK\n• Onboard Tenant: Name | +2547XXXXXXXX | Property | Unit | Rent | Start | End\n• Offboard Tenant: +2547XXXXXXXX (or Unit label) — keeps user record in system",
      timestamp: hoursAgoIso(2),
    },
  ];

  return {
    users,
    properties,
    leases,
    invoices,
    payments,
    feeInvoices,
    landlords,
    kraReturns,
    tickets,
    auditLogs,
    pendingTxs: new Map(),
    whatsappTenant,
    whatsappLandlord,
    pendingOtps: new Map(),
    revokedRefreshTokens: new Set(),
  };
}

const globalForMakao = globalThis as unknown as { __makaoStore?: MockStore };
export function getStore(): MockStore {
  if (!globalForMakao.__makaoStore) {
    globalForMakao.__makaoStore = createInitialStore();
  }
  return globalForMakao.__makaoStore;
}

function recordAudit(actor: string | null, action: string, targetType: string, targetId: string, reason: string) {
  getStore().auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    action,
    actor,
    target_object_type: targetType,
    target_object_id: targetId,
    reason,
    created_at: new Date().toISOString(),
  });
}

function syncKraCurrentMonth(landlordId: string) {
  const store = getStore();
  const period = currentMonthPeriod();
  const monthPrefix = period.start.slice(0, 7);
  const gross = store.payments
    .filter((p) => p.landlord_id === landlordId && p.received_at.slice(0, 7) === monthPrefix)
    .reduce((sum, p) => sum + Number(p.amount), 0);
  const existing = store.kraReturns.find((r) => r.landlord_id === landlordId && r.period === period.label);
  const ll = store.landlords.find((l) => l.landlord_id === landlordId);
  if (existing) {
    existing.gross_rental_income = gross;
    existing.tax_due = Math.round(gross * 0.075);
    if (ll?.kra_pin) existing.kra_pin = ll.kra_pin;
  } else if (ll) {
    store.kraReturns.unshift({
      id: `kra-${Date.now()}`,
      landlord_id: landlordId,
      landlord_name: ll.landlord_name,
      kra_pin: ll.kra_pin,
      period: period.label,
      period_start: period.start,
      period_end: period.end,
      gross_rental_income: gross,
      tax_rate: 0.075,
      tax_due: Math.round(gross * 0.075),
      status: ll.kra_pin ? "pending" : "not_configured",
      kra_reference: "",
      submitted_at: null,
    });
  }
}

export function buildInvoicePdfData(inv: MockInvoice): StandardDocumentData {
  const ll = getStore().landlords.find((l) => l.landlord_id === inv.landlord_id);
  const balance = Math.max(0, inv.amount_due - inv.amount_paid);
  return {
    kind: "INVOICE",
    title: "Tax Invoice",
    reference: inv.reference,
    issuedDate: inv.created_at.slice(0, 10),
    status: inv.status.toUpperCase(),
    landlordName: inv.landlord_name,
    landlordKraPin: ll?.kra_pin ?? "",
    propertyLabel: `${inv.property_name} — Unit ${inv.unit_label}`,
    tenantName: inv.tenant_name,
    tenantPhone: inv.tenant_phone,
    dueDateOrMethodLabel: "Due Date",
    dueDateOrMethod: inv.due_date,
    lineItems: [
      {
        description: "Monthly Residential Rent",
        reference: `${inv.period_start} to ${inv.period_end}`,
        amount: inv.amount_due.toLocaleString("en-KE", { minimumFractionDigits: 2 }),
      },
    ],
    subtotalLabel: "Amount Paid to Date",
    subtotalValue: `KES ${inv.amount_paid.toLocaleString("en-KE", { minimumFractionDigits: 2 })}`,
    totalLabel: "Balance Due",
    totalValue: `KES ${balance.toLocaleString("en-KE", { minimumFractionDigits: 2 })}`,
    footerNote: `Pay via FortPesa Channel #${ll?.channel_id ?? 4012} (M-Pesa STK Push or Card). Ref: ${inv.reference}.`,
  };
}

export function buildReceiptPdfData(pay: MockPayment): StandardDocumentData {
  const ll = getStore().landlords.find((l) => l.landlord_id === pay.landlord_id);
  const methodLabel = pay.payment_method === "card" ? "FortPesa Card Checkout" : "FortPesa M-Pesa STK Push";
  const amountNum = Number(pay.amount);
  const feeNum = Number(pay.platform_fee_amount);
  return {
    kind: "RECEIPT",
    title: "Official Receipt",
    reference: `RCPT-${pay.mpesa_transaction_id}`,
    issuedDate: pay.received_at.slice(0, 10),
    status: "PAID",
    landlordName: pay.landlord_name,
    landlordKraPin: ll?.kra_pin ?? "",
    propertyLabel: `${pay.property_name} — Unit ${pay.unit_label}`,
    tenantName: pay.tenant_name,
    tenantPhone: pay.tenant_phone,
    dueDateOrMethodLabel: "Payment Method",
    dueDateOrMethod: methodLabel,
    lineItems: [
      {
        description: `Rent Settlement (${methodLabel})`,
        reference: pay.invoice_reference,
        amount: amountNum.toLocaleString("en-KE", { minimumFractionDigits: 2 }),
      },
    ],
    subtotalLabel: "FortPesa Platform Fee (5%)",
    subtotalValue: `KES ${feeNum.toLocaleString("en-KE", { minimumFractionDigits: 2 })}`,
    totalLabel: "Total Received",
    totalValue: `KES ${amountNum.toLocaleString("en-KE", { minimumFractionDigits: 2 })}`,
    footerNote: `FortPesa Ref: ${pay.mpesa_transaction_id}. Electronically generated receipt valid without signature.`,
  };
}

export function renderInvoicePdfBuffer(invoiceId: string): { buffer: Buffer; filename: string } | null {
  const inv = getStore().invoices.find((i) => i.id === invoiceId);
  if (!inv) return null;
  return {
    buffer: generateStandardDocumentPdf(buildInvoicePdfData(inv)),
    filename: `invoice-${inv.reference}.pdf`,
  };
}

export function renderReceiptPdfBuffer(paymentId: string): { buffer: Buffer; filename: string } | null {
  const pay = getStore().payments.find((p) => p.id === paymentId);
  if (!pay) return null;
  return {
    buffer: generateStandardDocumentPdf(buildReceiptPdfData(pay)),
    filename: `receipt-${pay.mpesa_transaction_id}.pdf`,
  };
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized + "=".repeat((4 - (normalized.length % 4)) % 4), "base64").toString("utf8");
}

function signMockJwt(user: MockUser, tokenType: "access" | "refresh"): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = tokenType === "access" ? 60 * 15 : 60 * 60 * 24 * 7;
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      token_type: tokenType,
      user_id: user.id,
      username: user.username,
      role: user.role,
      is_super_admin: user.is_super_admin,
      iat: nowSec,
      exp: nowSec + ttl,
    }),
  );
  const signature = hmacSha256Hex(`${header}.${payload}`);
  return `${header}.${payload}.${base64UrlEncode(signature)}`;
}

function decodeMockJwt(token: string): { user_id?: string; token_type?: string; exp?: number } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const expectedSig = base64UrlEncode(hmacSha256Hex(`${parts[0]}.${parts[1]}`));
    if (!timingSafeEqualStr(parts[2], expectedSig)) return null;
    const payload = JSON.parse(base64UrlDecode(parts[1]));
    if (typeof payload.exp === "number" && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function checkLandlordIsolationIntegrity(): { ok: boolean; detail: string; conflicts: string[] } {
  const landlords = getStore().landlords;
  const waSeen = new Set<string>();
  const pnidSeen = new Set<string>();
  const chSeen = new Set<number>();
  const fpSeen = new Set<string>();
  const conflicts: string[] = [];

  for (const ll of landlords) {
    if (waSeen.has(ll.whatsapp_phone_number)) conflicts.push(`Duplicate WhatsApp number: ${ll.whatsapp_phone_number}`);
    waSeen.add(ll.whatsapp_phone_number);
    if (pnidSeen.has(ll.whatsapp_phone_number_id)) conflicts.push(`Duplicate WhatsApp phone_number_id: ${ll.whatsapp_phone_number_id}`);
    pnidSeen.add(ll.whatsapp_phone_number_id);
    if (chSeen.has(ll.channel_id)) conflicts.push(`Duplicate FortPesa channel ID: #${ll.channel_id}`);
    chSeen.add(ll.channel_id);
    if (fpSeen.has(ll.fortpesa_api_key_fingerprint)) conflicts.push(`Duplicate FortPesa API key fingerprint on ${ll.landlord_name}`);
    fpSeen.add(ll.fortpesa_api_key_fingerprint);
  }

  return {
    ok: conflicts.length === 0,
    detail:
      conflicts.length === 0
        ? `Verified ${landlords.length} landlord(s): every landlord has a unique WhatsApp number, phone_number_id, FortPesa channel, and API key fingerprint.`
        : conflicts.join("; "),
    conflicts,
  };
}

export function bindLandlordIsolationCredentials(params: {
  landlordId: string;
  whatsappPhone: string;
  whatsappPhoneNumberId: string;
  channelId: number;
  fortpesaApiKey?: string;
  actor: string;
}) {
  const store = getStore();
  const ll = store.landlords.find((l) => l.landlord_id === params.landlordId);
  if (!ll) return { ok: false as const, status: 404, error: "Landlord not found." };

  const cleanWa = normalizePhone(params.whatsappPhone);
  const cleanPnid = params.whatsappPhoneNumberId.trim();
  const cleanChannel = Number(params.channelId);
  if (!/^\+\d{10,15}$/.test(cleanWa)) {
    return { ok: false as const, status: 400, error: "WhatsApp number must be in E.164 format (+2547XXXXXXXX)." };
  }
  if (!cleanPnid) {
    return { ok: false as const, status: 400, error: "WhatsApp phone_number_id is required." };
  }
  if (!Number.isInteger(cleanChannel) || cleanChannel <= 0) {
    return { ok: false as const, status: 400, error: "FortPesa channel ID must be a positive integer." };
  }

  const nextFp = params.fortpesaApiKey?.trim()
    ? hmacSha256Hex(params.fortpesaApiKey.trim())
    : ll.fortpesa_api_key_fingerprint;

  const conflict = store.landlords.find(
    (other) =>
      other.landlord_id !== ll.landlord_id &&
      (other.whatsapp_phone_number === cleanWa ||
        other.whatsapp_phone_number_id === cleanPnid ||
        other.channel_id === cleanChannel ||
        other.fortpesa_api_key_fingerprint === nextFp),
  );
  if (conflict) {
    return {
      ok: false as const,
      status: 409,
      error: `Blocked: 1:1 isolation requires a unique WhatsApp number, phone_number_id, FortPesa channel, and API key per landlord (conflicts with ${conflict.landlord_name}).`,
    };
  }

  ll.whatsapp_phone_number = cleanWa;
  ll.whatsapp_phone_number_id = cleanPnid;
  ll.channel_id = cleanChannel;
  ll.fortpesa_api_key_fingerprint = nextFp;
  ll.updated_at = new Date().toISOString();
  recordAudit(
    params.actor,
    "landlord_isolation_updated",
    "LandlordCredentials",
    ll.landlord_id,
    `Bound unique WhatsApp ${cleanWa} and FortPesa #${cleanChannel} (${nextFp.slice(0, 12)}…)`,
  );
  return { ok: true as const, landlord: ll };
}

export function getAuthenticatedUserFromHeaders(headers?: HeadersInit): MockUser | null {
  const authHeader = new Headers(headers).get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const payload = decodeMockJwt(match[1]);
  if (!payload || payload.token_type !== "access") return null;
  return getStore().users.find((u) => u.id === payload.user_id) ?? null;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) return `+254${digits.slice(1)}`;
  if (digits.startsWith("254") && digits.length === 12) return `+${digits}`;
  return raw.startsWith("+") ? raw : `+${digits}`;
}

export function initiateFortPesaCharge(params: {
  kind: "rent" | "fee";
  invoiceId: string;
  method: PaymentMethod;
  phone?: string;
  actor: string;
}) {
  const store = getStore();
  if (params.kind === "rent") {
    const inv = store.invoices.find((i) => i.id === params.invoiceId);
    if (!inv) return { ok: false as const, error: "Invoice not found." };
    const remaining = Math.max(0, inv.amount_due - inv.amount_paid);
    if (remaining <= 0) return { ok: false as const, error: "Invoice is already paid." };
    const txUuid = `fp-${params.method}-${Date.now().toString(36).toUpperCase()}`;
    const checkoutUrl = params.method === "card" ? `https://fortpesa.co.ke/checkout/${txUuid}` : undefined;
    store.pendingTxs.set(txUuid, {
      tx_uuid: txUuid,
      kind: "rent",
      invoice_id: inv.id,
      method: params.method,
      amount: remaining,
      phone: params.phone || inv.tenant_phone,
      status: "pending",
      checkout_url: checkoutUrl,
      created_at: new Date().toISOString(),
    });
    recordAudit(params.actor, `fortpesa_${params.method}_initiated`, "Invoice", inv.reference, `KES ${remaining.toLocaleString()} initiated via FortPesa ${params.method.toUpperCase()}`);
    return { ok: true as const, tx_uuid: txUuid, amount: remaining, reference: inv.reference, method: params.method, checkout_url: checkoutUrl };
  }

  const fee = store.feeInvoices.find((f) => f.id === params.invoiceId);
  if (!fee) return { ok: false as const, error: "Fee invoice not found." };
  if (fee.status === "paid") return { ok: false as const, error: "Fee invoice already paid." };
  const txUuid = `fp-fee-${params.method}-${Date.now().toString(36).toUpperCase()}`;
  const checkoutUrl = params.method === "card" ? `https://fortpesa.co.ke/checkout/${txUuid}` : undefined;
  store.pendingTxs.set(txUuid, {
    tx_uuid: txUuid,
    kind: "fee",
    invoice_id: fee.id,
    method: params.method,
    amount: fee.total_amount,
    phone: params.phone || "+254700000002",
    status: "pending",
    checkout_url: checkoutUrl,
    created_at: new Date().toISOString(),
  });
  recordAudit(params.actor, `fortpesa_fee_${params.method}_initiated`, "FeeInvoice", fee.reference, `Platform fee KES ${fee.total_amount.toLocaleString()} initiated via FortPesa`);
  return { ok: true as const, tx_uuid: txUuid, amount: fee.total_amount, reference: fee.reference, method: params.method, checkout_url: checkoutUrl };
}

export function confirmFortPesaCharge(txUuid: string, actor: string) {
  const store = getStore();
  const tx = store.pendingTxs.get(txUuid);
  if (!tx) return { ok: false as const, error: "Transaction not found." };
  if (tx.status === "confirmed") return { ok: true as const, alreadyConfirmed: true, tx };
  tx.status = "confirmed";

  if (tx.kind === "rent") {
    const inv = store.invoices.find((i) => i.id === tx.invoice_id);
    if (!inv) return { ok: false as const, error: "Invoice not found." };
    inv.amount_paid = inv.amount_due;
    inv.status = "paid";
    inv.days_overdue = 0;
    const feeAmt = Math.round(tx.amount * 0.05);
    const refId = `FP-${tx.method === "card" ? "CRD" : "STK"}-${Math.floor(10000 + Math.random() * 89999)}`;
    const payment: MockPayment = {
      id: `pay-${Date.now()}`,
      invoice_id: inv.id,
      invoice_reference: inv.reference,
      landlord_id: inv.landlord_id,
      landlord_name: inv.landlord_name,
      tenant_name: inv.tenant_name,
      tenant_phone: inv.tenant_phone,
      property_name: inv.property_name,
      unit_label: inv.unit_label,
      amount: tx.amount.toFixed(2),
      platform_fee_amount: feeAmt.toFixed(2),
      payment_method: tx.method,
      mpesa_transaction_id: refId,
      fortpesa_tx_uuid: txUuid,
      received_at: new Date().toISOString(),
      reconciled: true,
    };
    store.payments.unshift(payment);
    syncKraCurrentMonth(inv.landlord_id);
    recordAudit(actor, "fortpesa_payment_confirmed", "Payment", refId, `Settled ${inv.reference} (KES ${tx.amount.toLocaleString()}) via FortPesa ${tx.method.toUpperCase()}; 5% fee KES ${feeAmt.toLocaleString()}`);
    return { ok: true as const, payment, invoice: inv, tx };
  }

  const fee = store.feeInvoices.find((f) => f.id === tx.invoice_id);
  if (!fee) return { ok: false as const, error: "Fee invoice not found." };
  fee.status = "paid";
  fee.payment_method = tx.method;
  fee.fortpesa_tx_uuid = txUuid;
  recordAudit(actor, "fee_invoice_paid_fortpesa", "FeeInvoice", fee.reference, `Confirmed KES ${fee.total_amount.toLocaleString()} platform fee via FortPesa ${tx.method.toUpperCase()}`);
  return { ok: true as const, feeInvoice: fee, tx };
}

export function onboardTenantViaWorkflow(params: {
  name: string;
  phone: string;
  propertyName: string;
  unitLabel: string;
  rent: number;
  startDate: string;
  endDate: string;
  actor: string;
}) {
  const store = getStore();
  const phone = normalizePhone(params.phone);
  const prop = store.properties.find((p) => p.name.toLowerCase() === params.propertyName.trim().toLowerCase());
  if (!prop) return { ok: false as const, error: `Property "${params.propertyName}" not found.` };

  let unit = prop.units.find((u) => u.label.toLowerCase() === params.unitLabel.trim().toLowerCase());
  if (!unit) {
    unit = {
      id: `u-${Date.now()}`,
      label: params.unitLabel.trim().toUpperCase(),
      unit_type: params.rent <= 10000 ? "bedsitter" : params.rent <= 16000 ? "studio" : params.rent <= 28000 ? "one_bedroom" : "two_bedroom",
      status: "vacant",
      monthly_rent: params.rent,
      vacant_days: 0,
    };
    prop.units.push(unit);
  }
  unit.status = "occupied";
  unit.monthly_rent = params.rent;
  unit.vacant_days = 0;

  let user = store.users.find((u) => u.phone_number === phone);
  if (!user) {
    const [first, ...rest] = params.name.trim().split(" ");
    user = {
      id: `usr-tenant-${Date.now()}`,
      username: `tenant.${phone.replace(/\D/g, "").slice(-6)}`,
      phone_number: phone,
      role: "tenant",
      is_phone_verified: true,
      is_super_admin: false,
      first_name: first || params.name,
      last_name: rest.join(" "),
      active: true,
      created_at: new Date().toISOString(),
    };
    store.users.push(user);
  } else {
    user.active = true;
    user.retained_after_offboard = false;
  }

  const lease: MockLease = {
    id: `ls-${Date.now()}`,
    property_id: prop.id,
    property_name: prop.name,
    unit_id: unit.id,
    unit_label: unit.label,
    tenant_user_id: user.id,
    tenant_name: params.name.trim(),
    tenant_phone: phone,
    rent_amount: params.rent,
    start_date: params.startDate,
    end_date: params.endDate,
    status: "active",
  };
  store.leases.unshift(lease);

  const period = currentMonthPeriod();
  const invRef = `RENT${Math.random().toString(16).slice(2, 10).toUpperCase()}`;
  const invoice: MockInvoice = {
    id: `inv-${Date.now()}`,
    reference: invRef,
    lease_id: lease.id,
    landlord_id: prop.landlord_id,
    landlord_name: prop.landlord_name,
    tenant_user_id: user.id,
    tenant_name: lease.tenant_name,
    tenant_phone: phone,
    property_name: prop.name,
    unit_label: unit.label,
    period_start: period.start,
    period_end: period.end,
    amount_due: params.rent,
    amount_paid: 0,
    due_date: period.start.slice(0, 8) + "05",
    days_overdue: 0,
    status: "open",
    created_at: new Date().toISOString(),
  };
  store.invoices.unshift(invoice);
  recordAudit(params.actor, "tenant_onboarded", "Lease", lease.id, `Onboarded ${lease.tenant_name} into ${prop.name} Unit ${unit.label} (KES ${params.rent.toLocaleString()}/mo)`);
  return { ok: true as const, user, lease, invoice };
}

export function offboardTenantViaWorkflow(identifier: string, actor: string) {
  const store = getStore();
  const clean = identifier.trim();
  const isPhone = /\d{7,}/.test(clean);
  const normalized = isPhone ? normalizePhone(clean) : "";

  const lease = store.leases.find((l) =>
    l.status === "active" &&
    (isPhone ? l.tenant_phone === normalized : l.unit_label.toLowerCase() === clean.toLowerCase()),
  );
  if (!lease) return { ok: false as const, error: `No active lease found matching "${clean}".` };

  lease.status = "terminated";
  const prop = store.properties.find((p) => p.id === lease.property_id);
  const unit = prop?.units.find((u) => u.id === lease.unit_id);
  if (unit) {
    unit.status = "vacant";
    unit.vacant_days = 1;
  }

  // CRITICAL: tenant remains in the system as a User record for audit/re-leasing.
  const user = store.users.find((u) => u.id === lease.tenant_user_id);
  if (user) {
    user.retained_after_offboard = true;
  }

  recordAudit(actor, "tenant_offboarded_retained", "Lease", lease.id, `Lease ended for ${lease.tenant_name} (Unit ${lease.unit_label}); user account retained in system.`);
  return { ok: true as const, lease, user };
}

export function handleWhatsAppMessage(role: "tenant" | "landlord", rawText: string, actor: string): WhatsAppMessageItem[] {
  const store = getStore();
  const thread = role === "tenant" ? store.whatsappTenant : store.whatsappLandlord;
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const now = new Date().toISOString();

  thread.push({ id: `wa-${Date.now()}-in`, direction: "inbound", text, timestamp: now });

  const reply = (msg: string, meta?: WhatsAppMessageItem["meta"]) => {
    thread.push({ id: `wa-${Date.now()}-${Math.floor(Math.random() * 999)}`, direction: "outbound", text: msg, timestamp: new Date().toISOString(), meta });
  };

  if (role === "tenant") {
    const tenantInvoices = store.invoices.filter((i) => i.tenant_user_id === "usr-tenant-01");
    const openInvoices = tenantInvoices.filter((i) => i.status !== "paid");
    const primaryOpen = openInvoices[0];

    if (lower === "1" || lower.includes("invoice")) {
      if (openInvoices.length === 0) {
        reply("You have no unpaid invoices. Everything is up to date!");
      } else {
        for (const inv of openInvoices.slice(0, 2)) {
          reply(
            `Invoice ${inv.reference}\n${inv.property_name} · Unit ${inv.unit_label}\nAmount due: KES ${(inv.amount_due - inv.amount_paid).toLocaleString()}\nDue: ${inv.due_date} (${inv.status.toUpperCase()})`,
            { kind: "pdf_link", invoiceId: inv.id, invoiceRef: inv.reference, pdfUrl: `/api/billing/invoices/${inv.id}/pdf`, pdfLabel: `Download ${inv.reference}.pdf` },
          );
        }
      }
    } else if (lower === "2" || lower.includes("arrear") || lower.includes("balance")) {
      const overdue = openInvoices.filter((i) => i.status === "overdue" || i.days_overdue > 0);
      const total = overdue.reduce((s, i) => s + (i.amount_due - i.amount_paid), 0);
      if (total === 0) {
        reply("Great news — you have KES 0 in arrears.");
      } else {
        reply(
          `Total Arrears: KES ${total.toLocaleString()} across ${overdue.length} invoice(s).\n` +
            overdue.map((i) => `• ${i.reference}: KES ${(i.amount_due - i.amount_paid).toLocaleString()} (${i.days_overdue} days overdue)`).join("\n") +
            `\n\nReply "3" for FortPesa STK Push or "4" for FortPesa Card checkout.`,
        );
      }
    } else if (lower === "3" || lower.includes("stk") || lower === "pay rent" || lower === "pay") {
      if (!primaryOpen) {
        reply("No open invoice found to pay right now.");
      } else {
        const res = initiateFortPesaCharge({ kind: "rent", invoiceId: primaryOpen.id, method: "stk", phone: primaryOpen.tenant_phone, actor });
        if (res.ok) {
          reply(
            `FortPesa STK Push initiated for ${res.reference}\nAmount: KES ${res.amount.toLocaleString()}\nPhone: ${primaryOpen.tenant_phone}\nTap below to confirm your M-Pesa PIN simulation.`,
            { kind: "stk_prompt", invoiceId: primaryOpen.id, invoiceRef: res.reference, amount: res.amount, txUuid: res.tx_uuid, paid: false },
          );
        } else {
          reply(`Could not start STK Push: ${res.error}`);
        }
      }
    } else if (lower === "4" || lower.includes("card")) {
      if (!primaryOpen) {
        reply("No open invoice found to pay by card.");
      } else {
        const res = initiateFortPesaCharge({ kind: "rent", invoiceId: primaryOpen.id, method: "card", actor });
        if (res.ok) {
          reply(
            `FortPesa Card Checkout ready for ${res.reference}\nAmount: KES ${res.amount.toLocaleString()}\nTap below to complete card settlement.`,
            { kind: "card_link", invoiceId: primaryOpen.id, invoiceRef: res.reference, amount: res.amount, txUuid: res.tx_uuid, checkoutUrl: res.checkout_url, paid: false },
          );
        } else {
          reply(`Could not create card session: ${res.error}`);
        }
      }
    } else if (lower === "5" || lower.includes("receipt")) {
      const latestPay = store.payments.find((p) => p.tenant_name === "Faith Mutua") ?? store.payments[0];
      if (!latestPay) {
        reply("No receipts recorded yet.");
      } else {
        reply(
          `Latest Receipt: ${latestPay.mpesa_transaction_id}\nAmount: KES ${Number(latestPay.amount).toLocaleString()} via FortPesa ${latestPay.payment_method.toUpperCase()}`,
          { kind: "pdf_link", pdfUrl: `/api/billing/payments/${latestPay.id}/receipt`, pdfLabel: `Download Receipt PDF` },
        );
      }
    } else if (lower === "6" || lower.includes("issue") || lower.includes("leak") || lower.includes("repair")) {
      const tkt: MockTicket = {
        id: `tkt-${Date.now().toString(36)}`,
        unit_label: "A1",
        property_name: "Kilimani Heights",
        tenant_name: "Faith Mutua",
        category: "Maintenance",
        description: text === "6" ? "Tenant requested maintenance check via WhatsApp." : text,
        status: "open",
        caretaker_name: "David Njoroge",
        created_at: new Date().toISOString(),
        resolved_at: null,
      };
      store.tickets.unshift(tkt);
      recordAudit(actor, "ticket_created_whatsapp", "MaintenanceTicket", tkt.id, tkt.description);
      reply(`Ticket ${tkt.id} opened for Unit A1 and assigned to caretaker David Njoroge.`);
    } else {
      reply("Reply with:\n1. Invoices (PDF)\n2. Arrears\n3. Pay Rent (FortPesa STK Push)\n4. Pay by Card (FortPesa)\n5. Latest Receipt PDF\n6. Report Issue");
    }
    return [...thread];
  }

  // --- Landlord WhatsApp workflows ---
  if (lower.startsWith("onboard tenant:") || lower.startsWith("add tenant:")) {
    const body = text.split(":", 2)[1] ?? "";
    const parts = body.split(/[|\n,]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length < 6) {
      reply("Format required:\nOnboard Tenant: Name | +2547XXXXXXXX | Property | Unit | Rent | StartDate | EndDate\nExample:\nOnboard Tenant: Jane Doe | +254722111222 | Kilimani Heights | A4 | 48000 | 2027-01-01 | 2027-12-31");
    } else {
      const rent = Number(parts[4]);
      const res = onboardTenantViaWorkflow({
        name: parts[0],
        phone: parts[1],
        propertyName: parts[2],
        unitLabel: parts[3],
        rent: Number.isFinite(rent) && rent > 0 ? rent : 45000,
        startDate: parts[5],
        endDate: parts[6] || "2027-12-31",
        actor,
      });
      if (res.ok) {
        reply(
          `Tenant onboarded!\n• Name: ${res.lease.tenant_name}\n• Unit: ${res.lease.property_name} — ${res.lease.unit_label} (now occupied)\n• Rent: KES ${res.lease.rent_amount.toLocaleString()}/mo\n• First Invoice: ${res.invoice.reference}`,
          { kind: "pdf_link", pdfUrl: `/api/billing/invoices/${res.invoice.id}/pdf`, pdfLabel: `Download ${res.invoice.reference}.pdf` },
        );
      } else {
        reply(`Onboarding failed: ${res.error}`);
      }
    }
  } else if (lower.startsWith("offboard tenant:")) {
    const target = text.split(":", 2)[1]?.trim() ?? "";
    const res = offboardTenantViaWorkflow(target, actor);
    if (res.ok) {
      reply(
        `Tenant offboarded from active lease.\n• Tenant: ${res.lease.tenant_name}\n• Unit freed: ${res.lease.property_name} — ${res.lease.unit_label} (now vacant)\n• User account RETAINED in Makao directory for history & re-leasing.`,
      );
    } else {
      reply(`Offboarding failed: ${res.error}`);
    }
  } else if (lower.includes("summary")) {
    const props = store.properties.filter((p) => p.landlord_id === "usr-landlord-01");
    const units = props.flatMap((p) => p.units);
    const occupied = units.filter((u) => u.status === "occupied").length;
    const arrears = store.invoices
      .filter((i) => i.landlord_id === "usr-landlord-01" && i.status !== "paid")
      .reduce((s, i) => s + (i.amount_due - i.amount_paid), 0);
    reply(`Portfolio Summary:\n• Occupancy: ${occupied}/${units.length} units (${Math.round((occupied / Math.max(1, units.length)) * 100)}%)\n• Open Arrears: KES ${arrears.toLocaleString()}\n• Payment Rail: FortPesa (STK Push & Card only)`);
  } else if (lower.includes("arrear")) {
    const overdue = store.invoices.filter((i) => i.landlord_id === "usr-landlord-01" && i.status !== "paid");
    if (overdue.length === 0) {
      reply("No open arrears across your properties.");
    } else {
      reply(
        "Outstanding Tenant Balances:\n" +
          overdue.map((i) => `• ${i.unit_label} (${i.tenant_name}): KES ${(i.amount_due - i.amount_paid).toLocaleString()} — ${i.status.toUpperCase()}`).join("\n"),
      );
    }
  } else if (lower.includes("pay fee")) {
    const openFee = store.feeInvoices.find((f) => f.landlord_id === "usr-landlord-01" && f.status !== "paid");
    if (!openFee) {
      reply("All platform fee invoices are settled.");
    } else {
      const res = initiateFortPesaCharge({ kind: "fee", invoiceId: openFee.id, method: "stk", phone: "+254700000002", actor });
      if (res.ok) {
        reply(
          `FortPesa STK Push sent for platform fee ${openFee.reference}\nAmount: KES ${openFee.total_amount.toLocaleString()} (5% Makao fee)`,
          { kind: "stk_prompt", invoiceId: openFee.id, invoiceRef: openFee.reference, amount: openFee.total_amount, txUuid: res.tx_uuid, paid: false },
        );
      }
    }
  } else {
    reply(
      "Landlord Commands:\n• Summary\n• Arrears\n• Pay Fees (FortPesa STK)\n• Onboard Tenant: Name | +2547... | Property | Unit | Rent | Start | End\n• Offboard Tenant: +2547... (or Unit label)",
    );
  }

  return [...thread];
}

export function buildAdminOverview() {
  const store = getStore();
  const units = store.properties.flatMap((p) => p.units);
  const occupied = units.filter((u) => u.status === "occupied").length;
  const vacantUnits = units.filter((u) => u.status === "vacant");
  const avgVacancyDays = vacantUnits.length > 0 ? Math.round(vacantUnits.reduce((s, u) => s + u.vacant_days, 0) / vacantUnits.length) : 0;

  const totalBilled = store.invoices.reduce((s, i) => s + i.amount_due, 0);
  const totalCollected = store.invoices.reduce((s, i) => s + i.amount_paid, 0);
  const collectionRate = totalBilled > 0 ? (totalCollected / totalBilled) * 100 : 0;

  const unpaidInvoices = store.invoices.filter((i) => i.status !== "paid");
  const totalArrears = unpaidInvoices.reduce((s, i) => s + (i.amount_due - i.amount_paid), 0);

  const aging = {
    current_1_30: 0,
    days_31_60: 0,
    days_61_90: 0,
    days_90_plus: 0,
  };
  for (const inv of unpaidInvoices) {
    const bal = inv.amount_due - inv.amount_paid;
    if (inv.days_overdue <= 30) aging.current_1_30 += bal;
    else if (inv.days_overdue <= 60) aging.days_31_60 += bal;
    else if (inv.days_overdue <= 90) aging.days_61_90 += bal;
    else aging.days_90_plus += bal;
  }

  const stkTotal = store.payments.filter((p) => p.payment_method === "stk").reduce((s, p) => s + Number(p.amount), 0);
  const cardTotal = store.payments.filter((p) => p.payment_method === "card").reduce((s, p) => s + Number(p.amount), 0);
  const reconciledCount = store.payments.filter((p) => p.reconciled).length;
  const reconciliationRate = store.payments.length > 0 ? (reconciledCount / store.payments.length) * 100 : 100;

  const platformFeesCollected = store.feeInvoices.filter((f) => f.status === "paid").reduce((s, f) => s + f.total_amount, 0);
  const platformFeesPending = store.feeInvoices.filter((f) => f.status !== "paid").reduce((s, f) => s + f.total_amount, 0);

  const kraCompliantCount = store.landlords.filter((l) => Boolean(l.kra_pin) && l.kra_status === "active").length;
  const kraComplianceRate = store.landlords.length > 0 ? Math.round((kraCompliantCount / store.landlords.length) * 100) : 0;

  const usersByRole: Record<string, number> = {};
  for (const u of store.users) {
    usersByRole[u.role] = (usersByRole[u.role] ?? 0) + 1;
  }

  const landlordsByStatus: Record<string, number> = {};
  for (const l of store.landlords) {
    landlordsByStatus[l.status] = (landlordsByStatus[l.status] ?? 0) + 1;
  }

  return {
    kpis: {
      totalUsers: store.users.length,
      retainedOffboardedUsers: store.users.filter((u) => u.retained_after_offboard).length,
      activeLandlords: store.landlords.filter((l) => l.status === "live").length,
      pendingOnboarding: store.landlords.filter((l) => l.status !== "live").length,
      openMaintenanceTickets: store.tickets.filter((t) => t.status !== "resolved").length,
      totalBilled,
      totalCollected,
      collectionRate,
      totalArrears,
      occupancyRate: units.length > 0 ? (occupied / units.length) * 100 : 0,
      occupiedUnits: occupied,
      totalUnits: units.length,
      avgVacancyDays,
      collectionVelocityDays: 4.8,
      reconciliationRate,
      platformFeesCollected,
      platformFeesPending,
      kraComplianceRate,
      kraCompliantCount,
      totalLandlords: store.landlords.length,
    },
    agingArrears: aging,
    channelSplit: {
      stk: stkTotal,
      card: cardTotal,
    },
    monthlySeries: [
      { month: "Jul", collected: 184000, arrears: 42000, fees: 9200 },
      { month: "Aug", collected: 198000, arrears: 36000, fees: 9900 },
      { month: "Sep", collected: 238000, arrears: 29000, fees: 11900 },
      { month: "Oct", collected: 245000, arrears: 31000, fees: 12250 },
      { month: "Nov", collected: 220000, arrears: 45000, fees: 11000 },
      { month: "Dec", collected: totalCollected, arrears: totalArrears, fees: Math.round(totalCollected * 0.05) },
    ],
    usersByRole,
    landlordsByStatus,
    unitTypeBreakdown: store.properties
      .flatMap((p) => p.units)
      .reduce<Record<string, number>>((acc, u) => {
        const label = UNIT_TYPE_LABELS[u.unit_type] ?? u.unit_type;
        acc[label] = (acc[label] ?? 0) + 1;
        return acc;
      }, {}),
    onboardingQueue: store.landlords.map((l) => ({
      landlordId: l.landlord_id,
      landlord: l.landlord_name,
      whatsappPhone: l.whatsapp_phone_number,
      whatsappPhoneNumberId: l.whatsapp_phone_number_id,
      channelId: l.channel_id,
      keyFingerprint: `${l.fortpesa_api_key_fingerprint.slice(0, 12)}…`,
      environment: l.environment,
      stkEnabled: l.stk_enabled,
      cardEnabled: l.card_enabled,
      walletBalance: l.wallet_balance_kes,
      kraPin: l.kra_pin || "Not set",
      status: l.status,
      date: l.updated_at.slice(0, 10),
    })),
    recentAuditLog: store.auditLogs.slice(0, 12).map((a) => ({
      id: a.id,
      action: a.action,
      actor: a.actor ?? "System",
      target: `${a.target_object_type}:${a.target_object_id}`,
      reason: a.reason,
      time: a.created_at.slice(0, 16).replace("T", " "),
    })),
    feeInvoices: store.feeInvoices,
    kraReturns: store.kraReturns,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function parseJsonBody(body: BodyInit | null | undefined): Record<string, unknown> {
  if (!body || typeof body !== "string") return {};
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function mockBackendFetch(path: string, init?: RequestInit): Promise<Response> {
  const store = getStore();
  const method = (init?.method ?? "GET").toUpperCase();
  const cleanPath = path.split("?")[0];
  const body = parseJsonBody(init?.body);

  // --- Auth endpoints ---
  if (cleanPath === "/api/auth/login/" && method === "POST") {
    const username = String(body.username ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const user = store.users.find((u) => u.username.toLowerCase() === username);
    if (!user || !password || !user.active) {
      return jsonResponse({ detail: "Invalid credentials. Try username: admin, landlord, reseller, investor, or caretaker." }, 401);
    }
    return jsonResponse({ access: signMockJwt(user, "access"), refresh: signMockJwt(user, "refresh"), user });
  }

  if (cleanPath === "/api/auth/otp/request/" && method === "POST") {
    const phone = normalizePhone(String(body.phone_number ?? ""));
    const code = "123456";
    store.pendingOtps.set(phone, code);
    const isProd = process.env.APP_ENV === "production";
    return jsonResponse({
      detail: "If an account exists for that phone number, a verification code has been sent.",
      ...(isProd ? {} : { debug_code: code }),
    });
  }

  if (cleanPath === "/api/auth/otp/verify/" && method === "POST") {
    const phone = normalizePhone(String(body.phone_number ?? ""));
    const code = String(body.code ?? "").trim();
    const isProd = process.env.APP_ENV === "production";
    const expected = store.pendingOtps.get(phone) ?? (isProd ? "" : "123456");
    if (!expected || !timingSafeEqualStr(code, expected)) {
      return jsonResponse({ detail: "Invalid or expired code." }, 400);
    }
    const user = store.users.find((u) => u.phone_number === phone) ?? store.users[1];
    if (!user.active) {
      return jsonResponse({ detail: "Account suspended." }, 403);
    }
    store.pendingOtps.delete(phone);
    return jsonResponse({ access: signMockJwt(user, "access"), refresh: signMockJwt(user, "refresh"), user });
  }

  if (cleanPath === "/api/auth/token/refresh/" && method === "POST") {
    const refresh = String(body.refresh ?? "");
    if (!refresh || store.revokedRefreshTokens.has(refresh)) return jsonResponse({ detail: "Token is invalid or expired." }, 401);
    const payload = decodeMockJwt(refresh);
    if (!payload || payload.token_type !== "refresh") return jsonResponse({ detail: "Token is invalid or expired." }, 401);
    const user = store.users.find((u) => u.id === payload.user_id);
    if (!user) return jsonResponse({ detail: "User not found." }, 401);
    return jsonResponse({ access: signMockJwt(user, "access"), refresh: signMockJwt(user, "refresh") });
  }

  if (cleanPath === "/api/auth/logout/" && method === "POST") {
    const refresh = String(body.refresh ?? "");
    if (refresh) store.revokedRefreshTokens.add(refresh);
    return jsonResponse({ ok: true });
  }

  if (cleanPath === "/api/auth/me/" && method === "GET") {
    const user = getAuthenticatedUserFromHeaders(init?.headers);
    if (!user) return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
    return jsonResponse(user);
  }

  const user = getAuthenticatedUserFromHeaders(init?.headers);
  if (!user) return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);

  if (cleanPath === "/api/admin/overview/" && method === "GET") {
    return jsonResponse(buildAdminOverview());
  }

  if (cleanPath === "/api/properties/" && method === "GET") {
    return jsonResponse(store.properties);
  }

  if (cleanPath === "/api/billing/payments/" && method === "GET") {
    return jsonResponse(store.payments);
  }

  if (cleanPath === "/api/billing/fee-ledger-entries/" && method === "GET") {
    return jsonResponse(store.payments.map((p) => ({ id: `fee-${p.id}`, platform_fee_amount: p.platform_fee_amount, created_at: p.received_at })));
  }

  if (cleanPath === "/api/maintenance/tickets/" && method === "GET") {
    return jsonResponse(store.tickets);
  }

  if (cleanPath === "/api/caretakers/me/" && method === "GET") {
    return jsonResponse({
      id: "ct-001",
      full_name: `${user.first_name} ${user.last_name}`,
      assignments: store.properties.map((property) => ({
        id: `asg-${property.id}`,
        property,
        effective_start: monthsAgoIso(8, 1).slice(0, 10),
        effective_end: null,
      })),
    });
  }

  if (cleanPath === "/api/partners/resellers/me/" && method === "GET") {
    return jsonResponse({
      id: "res-001",
      full_name: `${user.first_name} ${user.last_name}`,
      referred_landlords: [
        { id: "usr-landlord-01", full_name: "Wanjiku Mwangi", created_at: monthsAgoIso(10, 4) },
        { id: "usr-landlord-02", full_name: "Parklands Estates Ltd", created_at: monthsAgoIso(6, 15) },
        { id: "usr-landlord-03", full_name: "Runda Residences", created_at: monthsAgoIso(3, 9) },
      ],
      commission_rules: [
        { id: "rcr-01", landlord: "usr-landlord-01", landlord_name: "Wanjiku Mwangi", rate_percent: "15.0", is_perpetual: true, expires_at: null },
        { id: "rcr-02", landlord: "usr-landlord-02", landlord_name: "Parklands Estates Ltd", rate_percent: "12.5", is_perpetual: true, expires_at: null },
        { id: "rcr-03", landlord: "usr-landlord-03", landlord_name: "Runda Residences", rate_percent: "10.0", is_perpetual: false, expires_at: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10) },
      ],
      disbursements: [
        { id: "dis-r1", recipient_type: "reseller", amount: "18500.00", status: "pending", mpesa_conversation_id: "", created_at: monthsAgoIso(0, 2) },
        { id: "dis-r2", recipient_type: "reseller", amount: "16200.00", status: "confirmed", mpesa_conversation_id: "FP-PAY-00412", created_at: monthsAgoIso(1, 3) },
        { id: "dis-r3", recipient_type: "reseller", amount: "15800.00", status: "confirmed", mpesa_conversation_id: "FP-PAY-00389", created_at: monthsAgoIso(2, 3) },
        { id: "dis-r4", recipient_type: "reseller", amount: "14900.00", status: "confirmed", mpesa_conversation_id: "FP-PAY-00301", created_at: monthsAgoIso(3, 3) },
        { id: "dis-r5", recipient_type: "reseller", amount: "13400.00", status: "confirmed", mpesa_conversation_id: "FP-PAY-00245", created_at: monthsAgoIso(4, 3) },
        { id: "dis-r6", recipient_type: "reseller", amount: "11200.00", status: "confirmed", mpesa_conversation_id: "FP-PAY-00190", created_at: monthsAgoIso(5, 3) },
      ],
    });
  }

  if (cleanPath === "/api/partners/investors/me/" && method === "GET") {
    return jsonResponse({
      id: "inv-001",
      full_name: `${user.first_name} ${user.last_name}`,
      agreements: [
        { id: "rsa-01", organization: null, organization_name: null, basis: "gross_fee_revenue", rate_percent: "12.0", payout_cadence: "monthly", effective_start: monthsAgoIso(12, 1).slice(0, 10), effective_end: null },
        { id: "rsa-02", organization: "org-01", organization_name: "Kilimani Portfolio", basis: "net_profit", rate_percent: "8.5", payout_cadence: "quarterly", effective_start: monthsAgoIso(6, 1).slice(0, 10), effective_end: null },
      ],
      disbursements: [
        { id: "dis-i1", amount: "42000.00", status: "pending", mpesa_conversation_id: "", created_at: monthsAgoIso(0, 4) },
        { id: "dis-i2", amount: "38500.00", status: "confirmed", mpesa_conversation_id: "FP-INV-0091", created_at: monthsAgoIso(1, 5) },
        { id: "dis-i3", amount: "36000.00", status: "confirmed", mpesa_conversation_id: "FP-INV-0082", created_at: monthsAgoIso(2, 5) },
        { id: "dis-i4", amount: "34200.00", status: "confirmed", mpesa_conversation_id: "FP-INV-0074", created_at: monthsAgoIso(3, 5) },
        { id: "dis-i5", amount: "31800.00", status: "confirmed", mpesa_conversation_id: "FP-INV-0065", created_at: monthsAgoIso(4, 5) },
        { id: "dis-i6", amount: "29400.00", status: "confirmed", mpesa_conversation_id: "FP-INV-0051", created_at: monthsAgoIso(5, 5) },
      ],
    });
  }

  return jsonResponse({ detail: `Not found: ${cleanPath}` }, 404);
}
