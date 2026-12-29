"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatKES } from "@/lib/format";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import ChartCard from "@/components/ChartCard";

type PropertyItem = { id: string; name: string; units: Array<{ id: string; label: string; status: string; monthly_rent: number }> };
type LeaseItem = {
  id: string;
  property_name: string;
  unit_label: string;
  tenant_name: string;
  tenant_phone: string;
  rent_amount: number;
  start_date: string;
  end_date: string;
  status: "active" | "terminated";
};
type RetainedUser = { id: string; first_name: string; last_name: string; phone_number: string; username: string };

export default function LeasesAndOnboardingPage() {
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [leases, setLeases] = useState<LeaseItem[]>([]);
  const [retainedUsers, setRetainedUsers] = useState<RetainedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+2547");
  const [propertyName, setPropertyName] = useState("");
  const [unitLabel, setUnitLabel] = useState("");
  const [rent, setRent] = useState("48000");
  const [startDate, setStartDate] = useState("2027-01-01");
  const [endDate, setEndDate] = useState("2027-12-31");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/landlord/operations", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load leases.");
      const body = (await res.json()) as {
        properties: PropertyItem[];
        leases: LeaseItem[];
        retainedUsers: RetainedUser[];
      };
      setProperties(body.properties);
      setLeases(body.leases);
      setRetainedUsers(body.retainedUsers);
      if (!propertyName && body.properties.length > 0) setPropertyName(body.properties[0].name);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leases.");
    } finally {
      setLoading(false);
    }
  }, [propertyName]);

  useEffect(() => {
    load();
  }, [load]);

  const onboard = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("onboard");
    setNotice(null);
    try {
      const res = await fetch("/api/landlord/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "onboard_tenant",
          name,
          phone,
          propertyName,
          unitLabel,
          rent: Number(rent),
          startDate,
          endDate,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Onboarding failed.");
      setNotice(`Onboarded ${body.lease.tenant_name} into ${body.lease.property_name} Unit ${body.lease.unit_label}. First invoice ${body.invoice.reference} created.`);
      setName("");
      setPhone("+2547");
      setUnitLabel("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Onboarding failed.");
    } finally {
      setBusy(null);
    }
  };

  const offboard = async (lease: LeaseItem) => {
    setBusy(lease.id);
    setNotice(null);
    try {
      const res = await fetch("/api/landlord/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "offboard_tenant", identifier: lease.tenant_phone }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Offboarding failed.");
      setNotice(`Offboarded ${lease.tenant_name} from Unit ${lease.unit_label}. Unit is now vacant and user account is retained in Makao.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Offboarding failed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif text-[28px] font-medium text-ink-900">Tenant Onboarding &amp; Offboarding</h1>
            <p className="mt-1 text-sm text-ink-600">
              Create leases directly or via WhatsApp. Offboarding frees the unit while retaining the tenant as a User record for history and re-leasing.
            </p>
          </div>
          <Link
            href="/landlord/whatsapp"
            className="rounded-md border border-border bg-white px-3.5 py-2 text-xs font-medium text-ink-800 hover:bg-mist-100 whitespace-nowrap"
          >
            Open WhatsApp Workflow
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

        {!loading && (
          <>
            <ChartCard title="Onboard Tenant & Create Lease" description="Creates or reuses the tenant's User account and issues the first PDF invoice">
              <form onSubmit={onboard} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-ink-700">Tenant full name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jane Doe"
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700">WhatsApp phone</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+254722111222"
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700">Property</label>
                  <select
                    required
                    value={propertyName}
                    onChange={(e) => setPropertyName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
                  >
                    {properties.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700">Unit label</label>
                  <input
                    type="text"
                    required
                    value={unitLabel}
                    onChange={(e) => setUnitLabel(e.target.value)}
                    placeholder="A4"
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-sm uppercase text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700">Monthly rent (KES)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={rent}
                    onChange={(e) => setRent(e.target.value)}
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-sm tabular-nums text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700">Start date</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-xs text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700">End date</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-xs text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={busy === "onboard"}
                    className="w-full rounded-md bg-teal-600 px-4 py-2 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                  >
                    {busy === "onboard" ? "Onboarding..." : "Onboard tenant"}
                  </button>
                </div>
              </form>
            </ChartCard>

            <ChartCard title="Active & Terminated Leases" description="Offboarding terminates the lease and frees the unit while retaining the User account">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-ink-500">
                      <th className="py-2.5 pr-4 font-medium">Tenant</th>
                      <th className="py-2.5 pr-4 font-medium">Phone</th>
                      <th className="py-2.5 pr-4 font-medium">Property / Unit</th>
                      <th className="py-2.5 pr-4 text-right font-medium">Rent</th>
                      <th className="py-2.5 pr-4 font-medium">Term</th>
                      <th className="py-2.5 pr-4 font-medium">Status</th>
                      <th className="py-2.5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {leases.map((ls) => (
                      <tr key={ls.id}>
                        <td className="py-3 pr-4 font-medium text-ink-900">{ls.tenant_name}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-ink-700">{ls.tenant_phone}</td>
                        <td className="py-3 pr-4 text-xs text-ink-700">
                          {ls.property_name} · Unit {ls.unit_label}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-ink-900">
                          {formatKES(ls.rent_amount)}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-ink-600">
                          {ls.start_date} → {ls.end_date}
                        </td>
                        <td
                          className={cn(
                            "py-3 pr-4 text-xs font-medium capitalize",
                            ls.status === "active" ? "text-teal-700" : "text-gold-700",
                          )}
                        >
                          {ls.status === "active" ? "Active" : "Terminated (User retained)"}
                        </td>
                        <td className="py-3 text-right">
                          {ls.status === "active" ? (
                            <button
                              type="button"
                              disabled={busy === ls.id}
                              onClick={() => offboard(ls)}
                              className="rounded-md border border-rust-200 px-3 py-1 text-xs font-medium text-rust-700 hover:bg-rust-50 disabled:opacity-50 whitespace-nowrap"
                            >
                              Offboard (Retain User)
                            </button>
                          ) : (
                            <span className="text-xs text-ink-400">Account kept</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ChartCard>

            {retainedUsers.length > 0 && (
              <ChartCard title="Retained Past Tenants" description="Users kept in the system after lease termination for audit trail and quick re-leasing">
                <div className="divide-y divide-border text-sm">
                  {retainedUsers.map((u) => (
                    <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <p className="font-medium text-ink-900">
                          {u.first_name} {u.last_name}
                        </p>
                        <p className="font-mono text-xs text-ink-500">
                          @{u.username} · {u.phone_number}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-gold-700">Retained after offboard</span>
                    </div>
                  ))}
                </div>
              </ChartCard>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
