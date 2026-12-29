"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { formatKES } from "@/lib/format";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";

type WhatsAppMeta = {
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

type WhatsAppMessage = {
  id: string;
  direction: "inbound" | "outbound";
  text: string;
  timestamp: string;
  meta?: WhatsAppMeta;
};

const TENANT_QUICK_REPLIES = [
  { label: "1. Invoices", text: "1" },
  { label: "2. Arrears", text: "2" },
  { label: "3. Pay Rent STK", text: "3" },
  { label: "4. Pay by Card", text: "4" },
  { label: "5. Receipt PDF", text: "5" },
  { label: "6. Report Issue", text: "6" },
];

const LANDLORD_QUICK_REPLIES = [
  { label: "Summary", text: "Summary" },
  { label: "Arrears", text: "Arrears" },
  { label: "Pay Fees", text: "Pay Fees" },
  {
    label: "Onboard sample tenant",
    text: "Onboard Tenant: Jane Doe | +254722111222 | Kilimani Heights | A4 | 48000 | 2027-01-01 | 2027-12-31",
  },
  { label: "Offboard Unit A4", text: "Offboard Tenant: A4" },
];

export default function WhatsAppWorkflowsPage() {
  const [activeRole, setActiveRole] = useState<"tenant" | "landlord">("tenant");
  const [tenantThread, setTenantThread] = useState<WhatsAppMessage[]>([]);
  const [landlordThread, setLandlordThread] = useState<WhatsAppMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [confirmingTx, setConfirmingTx] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/whatsapp", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load WhatsApp conversations.");
      const body = (await res.json()) as {
        tenantThread: WhatsAppMessage[];
        landlordThread: WhatsAppMessage[];
      };
      setTenantThread(body.tenantThread);
      setLandlordThread(body.landlordThread);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load WhatsApp conversations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [tenantThread.length, landlordThread.length, activeRole]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setInput("");
    try {
      const res = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: activeRole, text: trimmed }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Failed to send message.");
      if (activeRole === "tenant") setTenantThread(body.messages);
      else setLandlordThread(body.messages);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Message failed.");
    } finally {
      setSending(false);
    }
  };

  const confirmFortPesa = async (txUuid: string) => {
    setConfirmingTx(txUuid);
    try {
      const res = await fetch("/api/billing/fortpesa/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tx_uuid: txUuid }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Confirmation failed.");
      }
      await loadThreads();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm FortPesa payment.");
    } finally {
      setConfirmingTx(null);
    }
  };

  const thread = activeRole === "tenant" ? tenantThread : landlordThread;
  const quickReplies = activeRole === "tenant" ? TENANT_QUICK_REPLIES : LANDLORD_QUICK_REPLIES;

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif text-[28px] font-medium text-ink-900">WhatsApp Customer &amp; Landlord Flows</h1>
            <p className="mt-1 text-sm text-ink-600">
              End-to-end WhatsApp journey for invoices, arrears, FortPesa STK &amp; Card checkout, PDF receipts, and tenant onboarding/offboarding (users retained).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveRole("tenant")}
              className={cn(
                "rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap",
                activeRole === "tenant" ? "bg-teal-600 text-white" : "border border-border bg-white text-ink-700 hover:bg-mist-100",
              )}
            >
              Tenant Journey
            </button>
            <button
              type="button"
              onClick={() => setActiveRole("landlord")}
              className={cn(
                "rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap",
                activeRole === "landlord" ? "bg-ink-900 text-mist-50" : "border border-border bg-white text-ink-700 hover:bg-mist-100",
              )}
            >
              Landlord Onboard / Offboard
            </button>
          </div>
        </div>

        {loading && <DashboardLoading />}
        {error && <DashboardError message={error} />}

        {!loading && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="flex h-[600px] flex-col overflow-hidden rounded-xl border border-border bg-surface-50 shadow-sm lg:col-span-2">
              <div className="flex items-center justify-between border-b border-border bg-ink-900 px-5 py-3 text-mist-50">
                <div>
                  <p className="text-sm font-medium">
                    {activeRole === "tenant" ? "Faith Mutua · Unit A1 (Kilimani Heights)" : "Wanjiku Mwangi · Landlord Ops"}
                  </p>
                  <p className="text-xs text-mist-300">
                    {activeRole === "tenant"
                      ? "Makao Tenant Bot · FortPesa STK & Card"
                      : "Makao Landlord Bot · Onboard / Offboard / Fees"}
                  </p>
                </div>
                <span className="text-xs font-medium text-teal-300">FortPesa Connected</span>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-surface-100 p-4 sm:p-5">
                {thread.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn("flex", msg.direction === "inbound" ? "justify-end" : "justify-start")}
                  >
                    <div
                      className={cn(
                        "max-w-[85%] rounded-lg px-4 py-3 text-sm shadow-sm",
                        msg.direction === "inbound"
                          ? "bg-teal-700 text-white"
                          : "border border-border bg-white text-ink-900",
                      )}
                    >
                      <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>

                      {msg.meta?.kind === "pdf_link" && msg.meta.pdfUrl && (
                        <a
                          href={msg.meta.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2.5 inline-block rounded border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
                        >
                          {msg.meta.pdfLabel || "Download PDF"}
                        </a>
                      )}

                      {(msg.meta?.kind === "stk_prompt" || msg.meta?.kind === "card_link") && msg.meta.txUuid && (
                        <div className="mt-3 rounded-md border border-border bg-surface-100 p-3 text-xs text-ink-800">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-medium">{msg.meta.invoiceRef}</span>
                            <span className="font-mono font-semibold tabular-nums">
                              {msg.meta.amount ? formatKES(msg.meta.amount) : ""}
                            </span>
                          </div>
                          {msg.meta.paid ? (
                            <p className="mt-2 font-medium text-teal-700">Confirmed via FortPesa — receipt posted below.</p>
                          ) : (
                            <button
                              type="button"
                              disabled={confirmingTx === msg.meta.txUuid}
                              onClick={() => confirmFortPesa(msg.meta!.txUuid!)}
                              className="mt-2.5 w-full rounded bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50"
                            >
                              {confirmingTx === msg.meta.txUuid
                                ? "Confirming..."
                                : msg.meta.kind === "stk_prompt"
                                  ? "Confirm M-Pesa PIN"
                                  : "Complete Card Payment"}
                            </button>
                          )}
                        </div>
                      )}

                      <p
                        className={cn(
                          "mt-1.5 text-right font-mono text-[10px]",
                          msg.direction === "inbound" ? "text-teal-100" : "text-ink-400",
                        )}
                      >
                        {msg.timestamp.slice(11, 16)}
                      </p>
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>

              <div className="border-t border-border bg-white p-3">
                <div className="mb-2.5 flex flex-wrap gap-1.5">
                  {quickReplies.map((qr) => (
                    <button
                      key={qr.label}
                      type="button"
                      disabled={sending}
                      onClick={() => sendMessage(qr.text)}
                      className="rounded border border-border bg-surface-100 px-2.5 py-1 text-xs font-medium text-ink-800 transition-colors hover:border-teal-500 hover:bg-teal-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      {qr.label}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage(input);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                      activeRole === "tenant"
                        ? 'Type "1", "2", "3", "4", "5", or describe an issue...'
                        : 'Type "Summary", "Onboard Tenant: ...", or "Offboard Tenant: A4"'
                    }
                    className="flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    className="rounded-md bg-teal-600 px-4 py-2 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                  >
                    Send
                  </button>
                </form>
              </div>
            </div>

            <div className="space-y-4">
              <div className="overflow-hidden rounded-xl border border-border bg-white">
                <img
                  src="/images/whatsapp_tenant_lifestyle_1798540828824.jpg"
                  alt="Tenant paying rent via WhatsApp and FortPesa"
                  referrerPolicy="no-referrer"
                  className="h-44 w-full object-cover"
                />
                <div className="p-4">
                  <h2 className="font-serif text-base font-medium text-ink-900">How workflows sync</h2>
                  <ul className="mt-2 space-y-2 text-xs leading-relaxed text-ink-600">
                    <li>Confirming STK Push or Card here updates the invoice ledger, records the 5% platform fee, and updates KRA MRI gross income.</li>
                    <li>Onboarding a tenant creates or reuses their user account, marks the unit occupied, and generates their first standardized PDF invoice.</li>
                    <li>Offboarding terminates the active lease and frees the unit while retaining the tenant as a User record in the Admin directory.</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
