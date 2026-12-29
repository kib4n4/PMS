import { NextRequest, NextResponse } from "next/server";
import { resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import { confirmFortPesaCharge, getStore } from "@/lib/mock-backend";
import {
  checkRateLimit,
  clientKeyFromRequest,
  csrfRejectedResponse,
  rateLimitedResponse,
  verifySameOrigin,
} from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) return csrfRejectedResponse();
  const rl = checkRateLimit(clientKeyFromRequest(request, "fortpesa-confirm"), 20, 60_000);
  if (!rl.allowed) return rateLimitedResponse(rl.retryAfterSec);

  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const txUuid = String(body?.tx_uuid ?? "");
  if (!txUuid) {
    return NextResponse.json({ detail: "tx_uuid is required." }, { status: 400 });
  }

  const result = confirmFortPesaCharge(txUuid, "fortpesa-webhook");
  if (!result.ok) {
    return NextResponse.json({ detail: result.error }, { status: 404 });
  }

  // Update matching WhatsApp prompt card if initiated from WhatsApp thread.
  const store = getStore();
  for (const thread of [store.whatsappTenant, store.whatsappLandlord]) {
    const promptMsg = thread.find((m) => m.meta?.txUuid === txUuid);
    if (promptMsg && promptMsg.meta) {
      promptMsg.meta.paid = true;
      if ("payment" in result && result.payment) {
        thread.push({
          id: `wa-rcpt-${Date.now()}`,
          direction: "outbound",
          text: `Payment confirmed via FortPesa ${result.payment.payment_method.toUpperCase()}!\nRef: ${result.payment.mpesa_transaction_id}\nAmount: KES ${Number(result.payment.amount).toLocaleString()}\nYour official receipt PDF is ready below.`,
          timestamp: new Date().toISOString(),
          meta: {
            kind: "pdf_link",
            pdfUrl: `/api/billing/payments/${result.payment.id}/receipt`,
            pdfLabel: `Download Receipt ${result.payment.mpesa_transaction_id}.pdf`,
          },
        });
      } else if ("feeInvoice" in result && result.feeInvoice) {
        thread.push({
          id: `wa-fee-${Date.now()}`,
          direction: "outbound",
          text: `Platform fee invoice ${result.feeInvoice.reference} settled via FortPesa (KES ${result.feeInvoice.total_amount.toLocaleString()}). Thank you!`,
          timestamp: new Date().toISOString(),
        });
      }
    }
  }

  return NextResponse.json(result);
}
