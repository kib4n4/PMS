"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { formatKES } from "@/lib/format";
import type { AdminOverview } from "@/app/admin/page";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import ChartCard from "@/components/ChartCard";

const statusStyle: Record<string, string> = {
  live: "text-teal-700 font-medium",
  awaiting_channel_approval: "text-gold-700 font-medium",
  sandbox_testing: "text-ink-700 font-medium",
  pending: "text-gold-700 font-medium",
  suspended: "text-rust-700 font-medium",
};

export default function AdminOnboardingPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/admin", { cache: "no-store" });
      if (!res.ok) throw new Error("Could not load onboarding queue.");
      setData((await res.json()) as AdminOverview);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load onboarding queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const mutate = async (key: string, payload: Record<string, unknown>, message: string) => {
    setBusy(key);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Update failed.");
      if (body.overview) setData(body.overview as AdminOverview);
      else await load();
      setNotice(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-[28px] font-medium text-ink-900">FortPesa Channel Onboarding</h1>
          <p className="mt-1 text-sm text-ink-600">
            Verify landlord FortPesa channels, monitor prepaid service wallets, toggle STK Push or Card rails, and promote to live.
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
          <ChartCard
            title="Registered Landlord Channels"
            description={`${data.kpis.activeLandlords} live · ${data.kpis.pendingOnboarding} awaiting review or testing`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-ink-500">
                    <th className="py-2.5 pr-4 font-medium">Landlord</th>
                    <th className="py-2.5 pr-4 font-medium">Channel ID</th>
                    <th className="py-2.5 pr-4 font-medium">Environment</th>
                    <th className="py-2.5 pr-4 font-medium">Wallet Balance</th>
                    <th className="py-2.5 pr-4 font-medium">KRA PIN</th>
                    <th className="py-2.5 pr-4 font-medium">STK Push</th>
                    <th className="py-2.5 pr-4 font-medium">Card</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Workflow Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.onboardingQueue.map((row) => (
                    <tr key={row.landlordId}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-ink-900">{row.landlord}</p>
                        <p className="text-xs text-ink-500">Updated {row.date}</p>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-800">#{row.channelId}</td>
                      <td className="py-3 pr-4 text-xs capitalize text-ink-700">{row.environment}</td>
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-ink-900">{formatKES(row.walletBalance)}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-700">{row.kraPin}</td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          disabled={busy === `stk-${row.landlordId}`}
                          onClick={() =>
                            mutate(
                              `stk-${row.landlordId}`,
                              { action: "toggle_landlord_method", landlordId: row.landlordId, method: "stk" },
                              `STK Push ${row.stkEnabled ? "disabled" : "enabled"} for ${row.landlord}.`,
                            )
                          }
                          className={cn(
                            "rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                            row.stkEnabled
                              ? "border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100"
                              : "border-border bg-white text-ink-600 hover:bg-mist-100",
                          )}
                        >
                          {row.stkEnabled ? "Enabled" : "Disabled"}
                        </button>
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          disabled={busy === `card-${row.landlordId}`}
                          onClick={() =>
                            mutate(
                              `card-${row.landlordId}`,
                              { action: "toggle_landlord_method", landlordId: row.landlordId, method: "card" },
                              `Card Checkout ${row.cardEnabled ? "disabled" : "enabled"} for ${row.landlord}.`,
                            )
                          }
                          className={cn(
                            "rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                            row.cardEnabled
                              ? "border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100"
                              : "border-border bg-white text-ink-600 hover:bg-mist-100",
                          )}
                        >
                          {row.cardEnabled ? "Enabled" : "Disabled"}
                        </button>
                      </td>
                      <td className={cn("py-3 pr-4 text-xs capitalize", statusStyle[row.status] ?? "text-ink-700")}>
                        {row.status.replace(/_/g, " ")}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          {row.status !== "live" && (
                            <button
                              type="button"
                              disabled={busy === `approve-${row.landlordId}`}
                              onClick={() =>
                                mutate(
                                  `approve-${row.landlordId}`,
                                  { action: "set_landlord_status", landlordId: row.landlordId, status: "live" },
                                  `${row.landlord} moved to Live.`,
                                )
                              }
                              className="rounded-md bg-teal-600 px-3 py-1 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                            >
                              Go Live
                            </button>
                          )}
                          {row.status === "live" && (
                            <button
                              type="button"
                              disabled={busy === `sandbox-${row.landlordId}`}
                              onClick={() =>
                                mutate(
                                  `sandbox-${row.landlordId}`,
                                  { action: "set_landlord_status", landlordId: row.landlordId, status: "sandbox_testing" },
                                  `${row.landlord} moved to Sandbox testing.`,
                                )
                              }
                              className="rounded-md border border-border px-3 py-1 text-xs font-medium text-ink-700 hover:bg-mist-100 disabled:opacity-50 whitespace-nowrap"
                            >
                              Sandbox
                            </button>
                          )}
                          {row.status !== "suspended" && (
                            <button
                              type="button"
                              disabled={busy === `suspend-${row.landlordId}`}
                              onClick={() =>
                                mutate(
                                  `suspend-${row.landlordId}`,
                                  { action: "set_landlord_status", landlordId: row.landlordId, status: "suspended" },
                                  `${row.landlord} suspended.`,
                                )
                              }
                              className="rounded-md border border-rust-200 px-3 py-1 text-xs font-medium text-rust-700 hover:bg-rust-50 disabled:opacity-50 whitespace-nowrap"
                            >
                              Suspend
                            </button>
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
      </div>
    </DashboardLayout>
  );
}
