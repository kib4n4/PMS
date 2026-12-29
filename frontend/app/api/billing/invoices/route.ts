import { NextRequest, NextResponse } from "next/server";
import { resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import { buildInvoicePdfData, buildReceiptPdfData, getStore } from "@/lib/mock-backend";

export async function GET(request: NextRequest) {
  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  const store = getStore();
  return NextResponse.json({
    invoices: store.invoices.map((inv) => ({
      ...inv,
      balance: Math.max(0, inv.amount_due - inv.amount_paid),
      pdfData: buildInvoicePdfData(inv),
    })),
    payments: store.payments.map((pay) => ({
      ...pay,
      pdfData: buildReceiptPdfData(pay),
    })),
    feeInvoices: store.feeInvoices,
  });
}
