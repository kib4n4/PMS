"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { formatKES } from "@/lib/format";
import type { AdminOverview } from "@/app/admin/page";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import KPICard from "@/components/KPICard";
import ChartCard from "@/components/ChartCard";
import { CheckCircleIcon, DollarSignIcon, TrendingUpIcon } from "@/components/Icons";

export default function AdminReconciliationPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/admin", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load fee reconciliation data.");
      setData((await res.json()) as AdminOverview);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load fee reconciliation data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const collectFee = async (feeId: string, ref: string, method: "stk" | "card") => {
    const key = `${feeId}-${method}`;
    setBusyKey(key);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "collect_fee_fortpesa", feeId, method }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Fee collection failed.");
      if (body.overview) setData(body.overview as AdminOverview);
      else await load();
      setNotice(`Collected platform fee ${ref} via FortPesa ${method.toUpperCase()} (${body.tx_uuid}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fee collection failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const totalChannel = data ? Math.max(1, data.channelSplit.stk + data.channelSplit.card) : 1;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-[28px] font-medium text-ink-900">Fee Reconciliation &amp; FortPesa Settlements</h1>
          <p className="mt-1 text-sm text-ink-600">
            Collect the platform&apos;s 5% fee cut exclusively through FortPesa STK Push or Card checkout.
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

        {loading && <DashboardLoading />}
        {error && <DashboardError message={error} />}

        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <KPICard
                title="Platform fees collected"
                value={formatKES(data.kpis.platformFeesCollected)}
                subtitle="Settled via FortPesa"
                accent="emerald"
                icon={<DollarSignIcon className="h-5 w-5" />}
              />
              <KPICard
                title="Outstanding fee invoices"
                value={formatKES(data.kpis.platformFeesPending)}
                subtitle="Ready for STK or Card push"
                accent="amber"
                icon={<TrendingUpIcon className="h-5 w-5" />}
              />
              <KPICard
                title="Webhook reconciliation"
                value={`${data.kpis.reconciliationRate.toFixed(1)}%`}
                subtitle="HMAC-SHA256 verified"
                accent="blue"
                icon={<CheckCircleIcon className="h-5 w-5" />}
              />
            </div>

            <ChartCard title="Settlement Rail Breakdown" description="Rent volume processed across FortPesa channels">
              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-medium text-ink-800">FortPesa M-Pesa STK Push</span>
                    <span className="font-mono tabular-nums text-teal-700">
                      {((data.channelSplit.stk / totalChannel) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-ink-900">
                    {formatKES(data.channelSplit.stk)}
                  </p>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded bg-mist-100">
                    <div className="h-full bg-teal-600" style={{ width: `${(data.channelSplit.stk / totalChannel) * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-medium text-ink-800">FortPesa Card Checkout</span>
                    <span className="font-mono tabular-nums text-gold-700">
                      {((data.channelSplit.card / totalChannel) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-ink-900">
                    {formatKES(data.channelSplit.card)}
                  </p>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded bg-mist-100">
                    <div className="h-full bg-gold-500" style={{ width: `${(data.channelSplit.card / totalChannel) * 100}%` }} />
                  </div>
                </div>
              </div>
            </ChartCard>

            <ChartCard
              title="Platform Fee Invoices (5% Cut)"
              description="Initiate FortPesa collection directly against open or overdue landlord fee invoices"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-ink-500">
                      <th className="py-2.5 pr-4 font-medium">Reference</th>
                      <th className="py-2.5 pr-4 font-medium">Landlord</th>
                      <th className="py-2.5 pr-4 font-medium">Period</th>
                      <th className="py-2.5 pr-4 text-right font-medium">Amount</th>
                      <th className="py-2.5 pr-4 font-medium">Status</th>
                      <th className="py-2.5 pr-4 font-medium">FortPesa Ref</th>
                      <th className="py-2.5 text-right font-medium">Collect via FortPesa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.feeInvoices.map((fee) => (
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
                        <td className="py-3 pr-4 font-mono text-xs text-ink-500">
                          {fee.fortpesa_tx_uuid ? `${fee.fortpesa_tx_uuid} (${(fee.payment_method ?? "stk").toUpperCase()})` : "—"}
                        </td>
                        <td className="py-3 text-right">
                          {fee.status === "paid" ? (
                            <span className="text-xs font-medium text-teal-700">Settled</span>
                          ) : (
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                disabled={busyKey === `${fee.id}-stk`}
                                onClick={() => collectFee(fee.id, fee.reference, "stk")}
                                className="rounded-md bg-teal-600 px-3 py-1 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                              >
                                Collect via FortPesa STK
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `${fee.id}-card`}
                                onClick={() => collectFee(fee.id, fee.reference, "card")}
                                className="rounded-md border border-border px-3 py-1 text-xs font-medium text-ink-800 hover:bg-mist-100 disabled:opacity-50 whitespace-nowrap"
                              >
                                Collect via Card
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
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
