"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatKES } from "@/lib/format";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import KPICard from "@/components/KPICard";
import ChartCard from "@/components/ChartCard";
import DashedRule from "@/components/DashedRule";
import RoleActionBar, { type RoleAction } from "@/components/RoleActionBar";
import {
  BuildingIcon,
  CheckCircleIcon,
  ClipboardListIcon,
  DollarSignIcon,
  ShieldIcon,
  TrendingUpIcon,
  UsersIcon,
  WrenchIcon,
} from "@/components/Icons";

export type AdminOverview = {
  kpis: {
    totalUsers: number;
    retainedOffboardedUsers: number;
    activeLandlords: number;
    pendingOnboarding: number;
    openMaintenanceTickets: number;
    totalBilled: number;
    totalCollected: number;
    collectionRate: number;
    totalArrears: number;
    occupancyRate: number;
    occupiedUnits: number;
    totalUnits: number;
    avgVacancyDays: number;
    collectionVelocityDays: number;
    reconciliationRate: number;
    platformFeesCollected: number;
    platformFeesPending: number;
    kraComplianceRate: number;
    kraCompliantCount: number;
    totalLandlords: number;
  };
  agingArrears: {
    current_1_30: number;
    days_31_60: number;
    days_61_90: number;
    days_90_plus: number;
  };
  channelSplit: {
    stk: number;
    card: number;
  };
  monthlySeries: Array<{
    month: string;
    collected: number;
    arrears: number;
    fees: number;
  }>;
  usersByRole: Record<string, number>;
  landlordsByStatus: Record<string, number>;
  unitTypeBreakdown?: Record<string, number>;
  onboardingQueue: Array<{
    landlordId: string;
    landlord: string;
    whatsappPhone?: string;
    channelId: number;
    keyFingerprint?: string;
    environment: string;
    stkEnabled: boolean;
    cardEnabled: boolean;
    walletBalance: number;
    kraPin: string;
    status: string;
    date: string;
  }>;
  recentAuditLog: Array<{
    id: string;
    action: string;
    actor: string;
    target: string;
    reason: string;
    time: string;
  }>;
  feeInvoices: Array<{
    id: string;
    reference: string;
    landlord_name: string;
    period: string;
    total_amount: number;
    status: string;
    payment_method?: string;
    fortpesa_tx_uuid: string;
  }>;
  kraReturns: Array<{
    id: string;
    landlord_name: string;
    kra_pin: string;
    period: string;
    gross_rental_income: number;
    tax_due: number;
    status: string;
    kra_reference: string;
  }>;
};

const adminActions: RoleAction[] = [
  { label: "Security 10/10", href: "/admin/security", variant: "primary" },
  { label: "FortPesa onboarding", href: "/admin/onboarding", variant: "secondary" },
  { label: "Fee reconciliation", href: "/admin/reconciliation", variant: "secondary" },
  { label: "Manage users", href: "/admin/users", variant: "secondary" },
  { label: "Audit log", href: "/admin/audit", variant: "ghost" },
];

const statusTextClass: Record<string, string> = {
  live: "text-teal-700 font-medium",
  accepted: "text-teal-700 font-medium",
  paid: "text-teal-700 font-medium",
  submitted: "text-gold-700 font-medium",
  awaiting_channel_approval: "text-gold-700 font-medium",
  sandbox_testing: "text-ink-700 font-medium",
  pending: "text-gold-700 font-medium",
  open: "text-gold-700 font-medium",
  overdue: "text-rust-700 font-medium",
  suspended: "text-rust-700 font-medium",
  not_configured: "text-rust-700 font-medium",
};

function labelForStatus(raw: string): string {
  return raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/admin", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Failed to load admin console.");
      }
      setData((await res.json()) as AdminOverview);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin console.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const runAction = async (key: string, payload: Record<string, unknown>, successMessage: string) => {
    setBusyKey(key);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || "Action failed.");
      }
      if (body.overview) {
        setData(body.overview as AdminOverview);
      } else {
        await loadData();
      }
      setNotice(successMessage);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif text-[28px] font-medium text-ink-900">Admin Operations Console</h1>
            <p className="mt-1 text-sm text-ink-600">
              Portfolio collections, arrears aging, FortPesa channel split, platform fee revenue, and KRA MRI compliance.
            </p>
          </div>
          <RoleActionBar actions={adminActions} />
        </div>

        {notice && (
          <div className="flex items-center justify-between rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm text-teal-800">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-xs font-medium underline whitespace-nowrap">
              Dismiss
            </button>
          </div>
        )}

        {isLoading && <DashboardLoading />}
        {error && <DashboardError message={error} />}
        {data && <AdminBody data={data} busyKey={busyKey} onAction={runAction} />}
      </div>
    </DashboardLayout>
  );
}

function AdminBody({
  data,
  busyKey,
  onAction,
}: {
  data: AdminOverview;
  busyKey: string | null;
  onAction: (key: string, payload: Record<string, unknown>, message: string) => Promise<void>;
}) {
  const { kpis, agingArrears, channelSplit, monthlySeries } = data;
  const maxMonthVal = Math.max(1, ...monthlySeries.map((m) => m.collected + m.arrears));
  const totalChannel = Math.max(1, channelSplit.stk + channelSplit.card);
  const stkShare = (channelSplit.stk / totalChannel) * 100;
  const cardShare = (channelSplit.card / totalChannel) * 100;

  const agingRows = [
    { label: "1–30 days", value: agingArrears.current_1_30, color: "bg-gold-400" },
    { label: "31–60 days", value: agingArrears.days_31_60, color: "bg-gold-600" },
    { label: "61–90 days", value: agingArrears.days_61_90, color: "bg-rust-500" },
    { label: "90+ days", value: agingArrears.days_90_plus, color: "bg-rust-700" },
  ];
  const maxAging = Math.max(1, ...agingRows.map((a) => a.value));

  return (
    <>
      {/* Primary Financial & Operational KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard
          variant="hero"
          title="Total collected"
          value={formatKES(kpis.totalCollected)}
          subtitle={`of ${formatKES(kpis.totalBilled)} billed · ${kpis.collectionRate.toFixed(1)}% rate`}
          accent="emerald"
          icon={<TrendingUpIcon className="h-6 w-6" />}
        />
        <KPICard
          title="Total arrears"
          value={formatKES(kpis.totalArrears)}
          subtitle={`Avg ${kpis.collectionVelocityDays} days to collect`}
          accent="rose"
          icon={<ClipboardListIcon className="h-6 w-6" />}
        />
        <KPICard
          title="Platform fees (5%)"
          value={formatKES(kpis.platformFeesCollected)}
          subtitle={`${formatKES(kpis.platformFeesPending)} pending via FortPesa`}
          accent="amber"
          icon={<DollarSignIcon className="h-6 w-6" />}
        />
        <KPICard
          title="Physical occupancy"
          value={`${kpis.occupancyRate.toFixed(1)}%`}
          subtitle={`${kpis.occupiedUnits}/${kpis.totalUnits} units · ${kpis.avgVacancyDays}d avg vacancy`}
          accent="blue"
          icon={<BuildingIcon className="h-6 w-6" />}
        />
      </div>

      {/* Secondary Compliance & Ledger Health KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Reconciliation rate"
          value={`${kpis.reconciliationRate.toFixed(1)}%`}
          subtitle="FortPesa webhook verified"
          accent="emerald"
          icon={<CheckCircleIcon className="h-5 w-5" />}
        />
        <KPICard
          title="KRA MRI readiness"
          value={`${kpis.kraComplianceRate}%`}
          subtitle={`${kpis.kraCompliantCount}/${kpis.totalLandlords} landlords PIN-active`}
          accent="amber"
          icon={<ShieldIcon className="h-5 w-5" />}
        />
        <KPICard
          title="Users & retained"
          value={kpis.totalUsers}
          subtitle={`${kpis.retainedOffboardedUsers} offboarded tenants retained`}
          accent="blue"
          icon={<UsersIcon className="h-5 w-5" />}
        />
        <KPICard
          title="Open tickets"
          value={kpis.openMaintenanceTickets}
          subtitle={`${kpis.activeLandlords} live · ${kpis.pendingOnboarding} onboarding`}
          accent="rose"
          icon={<WrenchIcon className="h-5 w-5" />}
        />
      </div>

      <DashedRule />

      {/* Collections vs Arrears + Aging + Channel Split */}
      <div className="grid gap-6 lg:grid-cols-3">
        <ChartCard
          title="6-Month Collections vs Arrears"
          description="Monthly rent settled via FortPesa compared against remaining arrears"
          className="lg:col-span-2"
        >
          <div className="flex h-60 items-end gap-3 pt-4">
            {monthlySeries.map((pt) => {
              const collectedH = Math.max(4, (pt.collected / maxMonthVal) * 100);
              const arrearsH = pt.arrears > 0 ? Math.max(4, (pt.arrears / maxMonthVal) * 100) : 0;
              return (
                <div key={pt.month} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-48 w-full flex-col-reverse items-stretch overflow-hidden rounded-t">
                    <div
                      className="w-full bg-teal-600 transition-all duration-500"
                      style={{ height: `${collectedH}%` }}
                      title={`Collected: ${formatKES(pt.collected)}`}
                    />
                    <div
                      className="w-full bg-rust-500 transition-all duration-500"
                      style={{ height: `${arrearsH}%` }}
                      title={`Arrears: ${formatKES(pt.arrears)}`}
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-medium text-ink-700">{pt.month}</p>
                    <p className="font-mono text-[11px] tabular-nums text-ink-500">{Math.round(pt.collected / 1000)}k</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-6 border-t border-border pt-3 text-xs text-ink-600">
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" />
              Collected (FortPesa)
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-rust-500" />
              Outstanding arrears
            </span>
          </div>
        </ChartCard>

        <div className="flex flex-col gap-6">
          <ChartCard title="Arrears Aging Buckets" description="Unpaid rent grouped by days past due">
            <div className="space-y-3">
              {agingRows.map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-700">{row.label}</span>
                    <span className="font-mono tabular-nums text-ink-900">{formatKES(row.value)}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded bg-mist-100">
                    <div
                      className={cn("h-full rounded transition-all", row.color)}
                      style={{ width: `${row.value > 0 ? Math.max(4, (row.value / maxAging) * 100) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </ChartCard>

          <ChartCard title="FortPesa Channel Split" description="Settled rent volume by payment rail">
            <div className="space-y-3">
              <div className="flex h-3 w-full overflow-hidden rounded bg-mist-100">
                <div className="bg-teal-600" style={{ width: `${stkShare}%` }} title={`M-Pesa STK: ${stkShare.toFixed(1)}%`} />
                <div className="bg-gold-500" style={{ width: `${cardShare}%` }} title={`Card: ${cardShare.toFixed(1)}%`} />
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-ink-500">M-Pesa STK Push</p>
                  <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-ink-900">{formatKES(channelSplit.stk)}</p>
                  <p className="font-mono tabular-nums text-teal-700">{stkShare.toFixed(1)}%</p>
                </div>
                <div className="border-l border-border pl-3">
                  <p className="text-ink-500">Card Checkout</p>
                  <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-ink-900">{formatKES(channelSplit.card)}</p>
                  <p className="font-mono tabular-nums text-gold-700">{cardShare.toFixed(1)}%</p>
                </div>
              </div>
            </div>
          </ChartCard>
        </div>
      </div>

      <DashedRule />

      {/* Portfolio Unit Type Mix */}
      {data.unitTypeBreakdown && (
        <ChartCard
          title="Managed Unit Type Mix"
          description="Covering bedsitters, studios, 1BR, 2BR, 3BR, single rooms, shops, and family houses"
        >
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
            {Object.entries(data.unitTypeBreakdown).map(([label, count]) => (
              <div key={label} className="flex items-baseline justify-between border-b border-border pb-2">
                <span className="text-sm text-ink-700">{label}</span>
                <span className="font-mono text-lg font-medium tabular-nums text-ink-900">{count}</span>
              </div>
            ))}
          </div>
        </ChartCard>
      )}

      {/* FortPesa Landlord Onboarding Queue */}
      <ChartCard
        title="FortPesa Channel Onboarding (1:1 Isolated)"
        description="Every landlord holds one dedicated WhatsApp number, one FortPesa channel, and one unique API key fingerprint"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-ink-500">
                <th className="py-2.5 pr-4 font-medium">Landlord &amp; WhatsApp</th>
                <th className="py-2.5 pr-4 font-medium">Channel &amp; Key</th>
                <th className="py-2.5 pr-4 font-medium">Rails</th>
                <th className="py-2.5 pr-4 font-medium">Wallet</th>
                <th className="py-2.5 pr-4 font-medium">KRA PIN</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.onboardingQueue.map((row) => (
                <tr key={row.landlordId}>
                  <td className="py-3 pr-4">
                    <p className="font-medium text-ink-900">{row.landlord}</p>
                    <p className="font-mono text-xs text-ink-500">{row.whatsappPhone ?? "—"}</p>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-ink-700">
                    #{row.channelId} · {row.environment}
                    <span className="block text-[11px] text-teal-700">{row.keyFingerprint ?? ""}</span>
                  </td>
                  <td className="py-3 pr-4 text-xs text-ink-700">
                    {[row.stkEnabled ? "STK" : null, row.cardEnabled ? "Card" : null].filter(Boolean).join(" / ") || "Disabled"}
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs tabular-nums text-ink-900">{formatKES(row.walletBalance)}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-ink-700">{row.kraPin}</td>
                  <td className={cn("py-3 pr-4 text-xs", statusTextClass[row.status] ?? "text-ink-700")}>
                    {labelForStatus(row.status)}
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex justify-end gap-2">
                      {row.status !== "live" && (
                        <button
                          type="button"
                          disabled={busyKey === `live-${row.landlordId}`}
                          onClick={() =>
                            onAction(
                              `live-${row.landlordId}`,
                              { action: "set_landlord_status", landlordId: row.landlordId, status: "live" },
                              `${row.landlord} approved for live FortPesa collection.`,
                            )
                          }
                          className="rounded-md bg-teal-600 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                        >
                          Approve
                        </button>
                      )}
                      {row.status !== "suspended" && (
                        <button
                          type="button"
                          disabled={busyKey === `susp-${row.landlordId}`}
                          onClick={() =>
                            onAction(
                              `susp-${row.landlordId}`,
                              { action: "set_landlord_status", landlordId: row.landlordId, status: "suspended" },
                              `${row.landlord} suspended from new charges.`,
                            )
                          }
                          className="rounded-md border border-border px-3 py-1 text-xs font-medium text-rust-700 transition-colors hover:bg-rust-50 disabled:opacity-50 whitespace-nowrap"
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

      {/* KRA Returns + Audit Log */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Per-Landlord KRA MRI Returns (7.5%)"
          description="Monthly Rental Income obligations calculated from FortPesa rent receipts"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-ink-500">
                  <th className="py-2 pr-3 font-medium">Landlord</th>
                  <th className="py-2 pr-3 font-medium">Period</th>
                  <th className="py-2 pr-3 text-right font-medium">Tax Due</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.kraReturns.map((ret) => (
                  <tr key={ret.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-ink-900">{ret.landlord_name}</p>
                      <p className="font-mono text-xs text-ink-500">{ret.kra_pin || "PIN missing"}</p>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-ink-700">{ret.period}</td>
                    <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-ink-900">
                      {formatKES(ret.tax_due)}
                    </td>
                    <td className={cn("py-2.5 pr-3 text-xs", statusTextClass[ret.status] ?? "text-ink-700")}>
                      {labelForStatus(ret.status)}
                    </td>
                    <td className="py-2.5 text-right">
                      {ret.status === "accepted" ? (
                        <span className="font-mono text-xs text-ink-500">{ret.kra_reference.slice(-8)}</span>
                      ) : (
                        <button
                          type="button"
                          disabled={!ret.kra_pin || busyKey === `kra-${ret.id}`}
                          onClick={() =>
                            onAction(
                              `kra-${ret.id}`,
                              { action: "file_kra_return", returnId: ret.id },
                              `KRA MRI return filed for ${ret.landlord_name}.`,
                            )
                          }
                          className="rounded-md bg-ink-900 px-3 py-1 text-xs font-medium text-mist-50 transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                        >
                          File Return
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>

        <ChartCard
          title="Recent Audit Activity"
          description="Immutable log of FortPesa events, KRA filings, and retained tenant offboardings"
        >
          <div className="divide-y divide-border">
            {data.recentAuditLog.slice(0, 6).map((entry) => (
              <div key={entry.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-medium text-ink-900">{entry.action}</span>
                  <span className="font-mono text-ink-500 whitespace-nowrap">{entry.time}</span>
                </div>
                <p className="mt-0.5 text-xs text-ink-600">{entry.reason}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 border-t border-border pt-3 text-right">
            <Link href="/admin/audit" className="text-xs font-medium text-teal-700 hover:underline">
              View full audit log &amp; export CSV
            </Link>
          </div>
        </ChartCard>
      </div>
    </>
  );
}
