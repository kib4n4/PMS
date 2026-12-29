"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { formatKES } from "@/lib/format";
import type { StandardDocumentData } from "@/lib/pdf-generator";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import ChartCard from "@/components/ChartCard";
import StandardDocumentModal from "@/components/StandardDocumentModal";

type InvoiceItem = {
  id: string;
  reference: string;
  tenant_name: string;
  tenant_phone: string;
  property_name: string;
  unit_label: string;
  amount_due: number;
  amount_paid: number;
  balance: number;
  due_date: string;
  status: string;
  pdfData: StandardDocumentData;
};

type PaymentItem = {
  id: string;
  invoice_reference: string;
  tenant_name: string;
  property_name: string;
  unit_label: string;
  amount: string;
  platform_fee_amount: string;
  payment_method: "stk" | "card";
  mpesa_transaction_id: string;
  received_at: string;
  pdfData: StandardDocumentData;
};

type FeeInvoiceItem = {
  id: string;
  reference: string;
  landlord_name: string;
  period: string;
  total_amount: number;
  status: string;
  payment_method?: "stk" | "card";
  fortpesa_tx_uuid: string;
};

type PendingPrompt = {
  tx_uuid: string;
  kind: "rent" | "fee";
  reference: string;
  method: "stk" | "card";
  amount: number;
  checkout_url?: string;
};

export default function LandlordInvoicesPage() {
  const [tab, setTab] = useState<"invoices" | "receipts" | "fees">("invoices");
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [feeInvoices, setFeeInvoices] = useState<FeeInvoiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingPrompt | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ doc: StandardDocumentData; pdfUrl: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/billing/invoices", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load invoices and receipts.");
      const body = (await res.json()) as {
        invoices: InvoiceItem[];
        payments: PaymentItem[];
        feeInvoices: FeeInvoiceItem[];
      };
      setInvoices(body.invoices);
      setPayments(body.payments);
      setFeeInvoices(body.feeInvoices);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load billing records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const initiate = async (kind: "rent" | "fee", invoiceId: string, method: "stk" | "card", phone?: string) => {
    const key = `${kind}-${invoiceId}-${method}`;
    setBusyKey(key);
    setNotice(null);
    try {
      const res = await fetch("/api/billing/fortpesa/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, invoiceId, method, phone }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Could not initiate FortPesa charge.");
      setPending({
        tx_uuid: body.tx_uuid,
        kind,
        reference: body.reference,
        method,
        amount: body.amount,
        checkout_url: body.checkout_url,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not initiate payment.");
    } finally {
      setBusyKey(null);
    }
  };

  const confirm = async () => {
    if (!pending) return;
    setBusyKey("confirm-tx");
    try {
      const res = await fetch("/api/billing/fortpesa/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tx_uuid: pending.tx_uuid }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Confirmation failed.");
      setNotice(
        pending.kind === "rent"
          ? `Confirmed ${formatKES(pending.amount)} via FortPesa ${pending.method.toUpperCase()}. Receipt PDF is now ready.`
          : `Platform fee ${pending.reference} settled via FortPesa ${pending.method.toUpperCase()}.`,
      );
      setPending(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confirmation failed.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-[28px] font-medium text-ink-900">Invoices, Receipts &amp; Platform Fees</h1>
          <p className="mt-1 text-sm text-ink-600">
            Standardized A4 PDF templates shared across invoices and receipts, powered strictly by FortPesa STK Push and Card.
          </p>
        </div>

        {notice && (
          <div className="flex items-center justify-between rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm text-teal-800">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-xs font-medium underline whitespace-nowrap">
              Dismiss
            </button>
          </div>
        )}

        {pending && (
          <div className="flex flex-col gap-3 rounded-lg border border-gold-300 bg-gold-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-ink-900">
                Pending FortPesa {pending.method === "stk" ? "M-Pesa STK Push" : "Card Checkout"} · {pending.reference}
              </p>
              <p className="mt-0.5 text-xs text-ink-700">
                Amount: <strong className="font-mono tabular-nums">{formatKES(pending.amount)}</strong> · Txn{" "}
                <span className="font-mono">{pending.tx_uuid}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busyKey === "confirm-tx"}
                onClick={confirm}
                className="rounded-md bg-teal-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
              >
                {pending.method === "stk" ? "Confirm M-Pesa PIN" : "Complete Card Payment"}
              </button>
              <button
                type="button"
                onClick={() => setPending(null)}
                className="rounded-md border border-border bg-white px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-mist-100 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          {(
            [
              { id: "invoices", label: `Tenant Invoices (${invoices.length})` },
              { id: "receipts", label: `Payment Receipts (${payments.length})` },
              { id: "fees", label: `Platform Fees 5% (${feeInvoices.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                tab === item.id ? "bg-ink-900 text-mist-50" : "border border-border bg-white text-ink-700 hover:bg-mist-100",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading && <DashboardLoading />}
        {error && <DashboardError message={error} />}

        {!loading && !error && tab === "invoices" && (
          <ChartCard title="Tenant Rent Invoices" description="Preview or download standardized PDFs and trigger FortPesa payments">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-ink-500">
                    <th className="py-2.5 pr-4 font-medium">Reference</th>
                    <th className="py-2.5 pr-4 font-medium">Tenant / Unit</th>
                    <th className="py-2.5 pr-4 font-medium">Due Date</th>
                    <th className="py-2.5 pr-4 text-right font-medium">Balance</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Documents &amp; FortPesa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-3 pr-4 font-mono text-xs font-medium text-ink-900">{inv.reference}</td>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-ink-900">{inv.tenant_name}</p>
                        <p className="text-xs text-ink-500">
                          {inv.property_name} · {inv.unit_label}
                        </p>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-600">{inv.due_date}</td>
                      <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-ink-900">
                        {formatKES(inv.balance)}
                      </td>
                      <td
                        className={cn(
                          "py-3 pr-4 text-xs font-medium capitalize",
                          inv.status === "paid" ? "text-teal-700" : inv.status === "overdue" ? "text-rust-700" : "text-gold-700",
                        )}
                      >
                        {inv.status}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc({ doc: inv.pdfData, pdfUrl: `/api/billing/invoices/${inv.id}/pdf` })}
                            className="rounded border border-border px-2.5 py-1 text-xs font-medium text-ink-800 hover:bg-mist-100 whitespace-nowrap"
                          >
                            Preview PDF
                          </button>
                          <a
                            href={`/api/billing/invoices/${inv.id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded border border-border px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 whitespace-nowrap"
                          >
                            Download PDF
                          </a>
                          {inv.balance > 0 && (
                            <>
                              <button
                                type="button"
                                disabled={busyKey === `rent-${inv.id}-stk`}
                                onClick={() => initiate("rent", inv.id, "stk", inv.tenant_phone)}
                                className="rounded bg-teal-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                              >
                                Pay via FortPesa STK
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `rent-${inv.id}-card`}
                                onClick={() => initiate("rent", inv.id, "card", inv.tenant_phone)}
                                className="rounded bg-ink-900 px-2.5 py-1 text-xs font-medium text-mist-50 hover:bg-ink-700 disabled:opacity-50 whitespace-nowrap"
                              >
                                Pay via Card
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ChartCard>
        )}

        {!loading && !error && tab === "receipts" && (
          <ChartCard title="Official Payment Receipts" description="Generated automatically on every confirmed FortPesa STK or Card settlement">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-ink-500">
                    <th className="py-2.5 pr-4 font-medium">Receipt Ref</th>
                    <th className="py-2.5 pr-4 font-medium">Tenant / Unit</th>
                    <th className="py-2.5 pr-4 font-medium">Rail</th>
                    <th className="py-2.5 pr-4 text-right font-medium">Amount</th>
                    <th className="py-2.5 pr-4 text-right font-medium">5% Fee</th>
                    <th className="py-2.5 pr-4 font-medium">Date</th>
                    <th className="py-2.5 text-right font-medium">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {payments.map((pay) => (
                    <tr key={pay.id}>
                      <td className="py-3 pr-4 font-mono text-xs font-medium text-ink-900">{pay.mpesa_transaction_id}</td>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-ink-900">{pay.tenant_name}</p>
                        <p className="text-xs text-ink-500">
                          {pay.property_name} · {pay.unit_label}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium uppercase text-teal-700">{pay.payment_method}</td>
                      <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-ink-900">
                        {formatKES(Number(pay.amount))}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-ink-600">
                        {formatKES(Number(pay.platform_fee_amount))}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-600">{pay.received_at.slice(0, 10)}</td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc({ doc: pay.pdfData, pdfUrl: `/api/billing/payments/${pay.id}/receipt` })}
                            className="rounded border border-border px-2.5 py-1 text-xs font-medium text-ink-800 hover:bg-mist-100 whitespace-nowrap"
                          >
                            Preview PDF
                          </button>
                          <a
                            href={`/api/billing/payments/${pay.id}/receipt`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded border border-border px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 whitespace-nowrap"
                          >
                            Download PDF
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ChartCard>
        )}

        {!loading && !error && tab === "fees" && (
          <ChartCard title="Makao Platform Fee Invoices (5%)" description="Settle your platform fees directly via FortPesa STK Push or Card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-ink-500">
                    <th className="py-2.5 pr-4 font-medium">Reference</th>
                    <th className="py-2.5 pr-4 font-medium">Landlord</th>
                    <th className="py-2.5 pr-4 font-medium">Period</th>
                    <th className="py-2.5 pr-4 text-right font-medium">Amount</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Settle via FortPesa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {feeInvoices.map((fee) => (
                    <tr key={fee.id}>
                      <td className="py-3 pr-4 font-mono text-xs font-medium text-ink-900">{fee.reference}</td>
                      <td className="py-3 pr-4 text-ink-800">{fee.landlord_name}</td>
                      <td className="py-3 pr-4 text-xs text-ink-600">{fee.period}</td>
                      <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-ink-900">
                        {formatKES(fee.total_amount)}
                      </td>
                      <td
                        className={cn(
                          "py-3 pr-4 text-xs font-medium capitalize",
                          fee.status === "paid" ? "text-teal-700" : fee.status === "overdue" ? "text-rust-700" : "text-gold-700",
                        )}
                      >
                        {fee.status}
                      </td>
                      <td className="py-3 text-right">
                        {fee.status === "paid" ? (
                          <span className="font-mono text-xs text-teal-700">
                            Paid ({(fee.payment_method ?? "stk").toUpperCase()})
                          </span>
                        ) : (
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              disabled={busyKey === `fee-${fee.id}-stk`}
                              onClick={() => initiate("fee", fee.id, "stk")}
                              className="rounded bg-teal-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                            >
                              Pay via FortPesa STK
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `fee-${fee.id}-card`}
                              onClick={() => initiate("fee", fee.id, "card")}
                              className="rounded bg-ink-900 px-2.5 py-1 text-xs font-medium text-mist-50 hover:bg-ink-700 disabled:opacity-50 whitespace-nowrap"
                            >
                              Pay via Card
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ChartCard>
        )}

        {previewDoc && (
          <StandardDocumentModal doc={previewDoc.doc} pdfUrl={previewDoc.pdfUrl} onClose={() => setPreviewDoc(null)} />
        )}
      </div>
    </DashboardLayout>
  );
}
