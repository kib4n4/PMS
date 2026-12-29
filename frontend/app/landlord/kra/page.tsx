"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { formatKES } from "@/lib/format";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import ChartCard from "@/components/ChartCard";

type KraLandlord = {
  landlord_id: string;
  landlord_name: string;
  kra_pin: string;
  kra_status: string;
  environment: string;
};

type KraReturn = {
  id: string;
  landlord_id: string;
  landlord_name: string;
  kra_pin: string;
  period: string;
  gross_rental_income: number;
  tax_rate: number;
  tax_due: number;
  status: string;
  kra_reference: string;
  submitted_at: string | null;
};

const statusColor: Record<string, string> = {
  accepted: "text-teal-700 font-medium",
  submitted: "text-gold-700 font-medium",
  pending: "text-gold-700 font-medium",
  not_configured: "text-rust-700 font-medium",
  rejected: "text-rust-700 font-medium",
};

export default function LandlordKraPage() {
  const [landlords, setLandlords] = useState<KraLandlord[]>([]);
  const [returns, setReturns] = useState<KraReturn[]>([]);
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/kra/returns", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load KRA returns.");
      const body = (await res.json()) as { landlords: KraLandlord[]; returns: KraReturn[] };
      setLandlords(body.landlords);
      setReturns(body.returns);
      setPinDrafts((prev) => {
        const next = { ...prev };
        for (const l of body.landlords) {
          if (next[l.landlord_id] === undefined) next[l.landlord_id] = l.kra_pin || "";
        }
        return next;
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load KRA returns.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const savePin = async (landlordId: string, name: string) => {
    const kraPin = (pinDrafts[landlordId] ?? "").trim().toUpperCase();
    setBusyKey(`pin-${landlordId}`);
    setNotice(null);
    try {
      const res = await fetch("/api/kra/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_kra_pin", landlordId, kraPin }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Could not save KRA PIN.");
      setNotice(`Saved KRA PIN ${kraPin} for ${name}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save KRA PIN.");
    } finally {
      setBusyKey(null);
    }
  };

  const fileReturn = async (returnId: string, name: string, period: string) => {
    setBusyKey(`file-${returnId}`);
    setNotice(null);
    try {
      const res = await fetch("/api/kra/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "file_return", returnId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Could not file KRA return.");
      setNotice(`KRA MRI 7.5% return filed for ${name} (${period}).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not file KRA return.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-[28px] font-medium text-ink-900">KRA MRI Returns (7.5% per Landlord)</h1>
          <p className="mt-1 text-sm text-ink-600">
            Configure each landlord&apos;s KRA PIN and submit Monthly Rental Income returns automatically computed from settled FortPesa rent.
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

        {!loading && (
          <>
            <ChartCard title="Landlord KRA PIN Profiles" description="Format: A014829301K (individual) or P051928374M (company)">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-ink-500">
                      <th className="py-2.5 pr-4 font-medium">Landlord</th>
                      <th className="py-2.5 pr-4 font-medium">Status</th>
                      <th className="py-2.5 pr-4 font-medium">KRA PIN</th>
                      <th className="py-2.5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {landlords.map((ll) => (
                      <tr key={ll.landlord_id}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-ink-900">{ll.landlord_name}</p>
                          <p className="text-xs capitalize text-ink-500">FortPesa {ll.environment}</p>
                        </td>
                        <td
                          className={cn(
                            "py-3 pr-4 text-xs capitalize",
                            ll.kra_status === "active" ? "text-teal-700 font-medium" : "text-rust-700 font-medium",
                          )}
                        >
                          {ll.kra_status.replace(/_/g, " ")}
                        </td>
                        <td className="py-3 pr-4">
                          <input
                            type="text"
                            value={pinDrafts[ll.landlord_id] ?? ""}
                            onChange={(e) =>
                              setPinDrafts((prev) => ({ ...prev, [ll.landlord_id]: e.target.value.toUpperCase() }))
                            }
                            placeholder="A014829301K"
                            className="w-40 rounded border border-border bg-white px-2.5 py-1.5 font-mono text-xs text-ink-900 focus:border-teal-600 focus:outline-none"
                          />
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            disabled={busyKey === `pin-${ll.landlord_id}`}
                            onClick={() => savePin(ll.landlord_id, ll.landlord_name)}
                            className="rounded-md bg-ink-900 px-3 py-1.5 text-xs font-medium text-mist-50 hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap"
                          >
                            Save KRA PIN
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ChartCard>

            <ChartCard title="Monthly Rental Income Ledger" description="Flat 7.5% tax due calculated on gross FortPesa rent received per period">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-ink-500">
                      <th className="py-2.5 pr-4 font-medium">Landlord</th>
                      <th className="py-2.5 pr-4 font-medium">KRA PIN</th>
                      <th className="py-2.5 pr-4 font-medium">Period</th>
                      <th className="py-2.5 pr-4 text-right font-medium">Gross Rent</th>
                      <th className="py-2.5 pr-4 text-right font-medium">MRI Due (7.5%)</th>
                      <th className="py-2.5 pr-4 font-medium">Status</th>
                      <th className="py-2.5 text-right font-medium">Filing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {returns.map((ret) => (
                      <tr key={ret.id}>
                        <td className="py-3 pr-4 font-medium text-ink-900">{ret.landlord_name}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-ink-700">{ret.kra_pin || "Not configured"}</td>
                        <td className="py-3 pr-4 text-xs text-ink-700">{ret.period}</td>
                        <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-ink-900">
                          {formatKES(ret.gross_rental_income)}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-xs font-medium tabular-nums text-ink-900">
                          {formatKES(ret.tax_due)}
                        </td>
                        <td className={cn("py-3 pr-4 text-xs capitalize", statusColor[ret.status] ?? "text-ink-700")}>
                          {ret.status.replace(/_/g, " ")}
                        </td>
                        <td className="py-3 text-right">
                          {ret.status === "accepted" ? (
                            <span className="font-mono text-xs text-teal-700">{ret.kra_reference}</span>
                          ) : (
                            <button
                              type="button"
                              disabled={!ret.kra_pin || busyKey === `file-${ret.id}`}
                              onClick={() => fileReturn(ret.id, ret.landlord_name, ret.period)}
                              className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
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
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
