"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatKES } from "@/lib/format";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import ChartCard from "@/components/ChartCard";

type InvoiceItem = {
  id: string;
  reference: string;
  tenant_name: string;
  tenant_phone: string;
  property_name: string;
  unit_label: string;
  amount_due: number;
  amount_paid: number;
  due_date: string;
  days_overdue: number;
  status: string;
};

export default function LandlordRemindersPage() {
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/landlord/operations", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load unpaid invoices.");
      const body = (await res.json()) as { invoices: InvoiceItem[] };
      setInvoices(body.invoices.filter((i) => i.status !== "paid"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load unpaid invoices.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sendReminder = async (inv: InvoiceItem) => {
    setBusyId(inv.id);
    setNotice(null);
    try {
      const res = await fetch("/api/landlord/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_whatsapp_reminder", invoiceId: inv.id }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Could not send reminder.");
      setNotice(`Sent WhatsApp rent reminder with FortPesa STK/Card instructions and PDF link to ${inv.tenant_name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reminder.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif text-[28px] font-medium text-ink-900">WhatsApp Rent Reminders</h1>
            <p className="mt-1 text-sm text-ink-600">
              Send targeted arrears reminders containing the tenant&apos;s standardized PDF invoice and FortPesa STK Push prompt.
            </p>
          </div>
          <Link
            href="/landlord/whatsapp"
            className="rounded-md border border-border bg-white px-3.5 py-2 text-xs font-medium text-ink-800 hover:bg-mist-100 whitespace-nowrap"
          >
            View WhatsApp Thread
          </Link>
        </div>

        {notice && (
          <div className="flex items-center justify-between rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm text-teal-800">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-xs font-medium underline whitespace-nowrap">
              Dismiss
            </button>
          </div>
        )}

        {loading && <DashboardLoading />}
        {error && <DashboardError message={error} />}

        {!loading && !error && (
          <ChartCard title="Unpaid & Overdue Invoices" description={`${invoices.length} invoice(s) eligible for WhatsApp reminder`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-ink-500">
                    <th className="py-2.5 pr-4 font-medium">Reference</th>
                    <th className="py-2.5 pr-4 font-medium">Tenant / Unit</th>
                    <th className="py-2.5 pr-4 font-medium">Phone</th>
                    <th className="py-2.5 pr-4 text-right font-medium">Balance</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {invoices.map((inv) => {
                    const balance = Math.max(0, inv.amount_due - inv.amount_paid);
                    return (
                      <tr key={inv.id}>
                        <td className="py-3 pr-4 font-mono text-xs font-medium text-ink-900">{inv.reference}</td>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-ink-900">{inv.tenant_name}</p>
                          <p className="text-xs text-ink-500">
                            {inv.property_name} · Unit {inv.unit_label}
                          </p>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-ink-700">{inv.tenant_phone}</td>
                        <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-ink-900">
                          {formatKES(balance)}
                        </td>
                        <td
                          className={cn(
                            "py-3 pr-4 text-xs font-medium capitalize",
                            inv.status === "overdue" ? "text-rust-700" : "text-gold-700",
                          )}
                        >
                          {inv.status}
                          {inv.days_overdue > 0 ? ` (${inv.days_overdue}d)` : ""}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            disabled={busyId === inv.id}
                            onClick={() => sendReminder(inv)}
                            className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                          >
                            {busyId === inv.id ? "Sending..." : "Send WhatsApp Reminder"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {invoices.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-sm text-ink-500">
                        All tenant invoices are currently paid.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </ChartCard>
        )}
      </div>
    </DashboardLayout>
  );
}
