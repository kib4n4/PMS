"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AdminOverview } from "@/app/admin/page";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import ChartCard from "@/components/ChartCard";

export default function AdminAuditPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [actorFilter, setActorFilter] = useState("all");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/admin", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load audit log.");
      setData((await res.json()) as AdminOverview);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit log.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const logs = data?.recentAuditLog ?? [];
  const actors = useMemo(() => Array.from(new Set(logs.map((l) => l.actor))), [logs]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((entry) => {
      if (actorFilter !== "all" && entry.actor !== actorFilter) return false;
      if (!q) return true;
      return `${entry.action} ${entry.actor} ${entry.target} ${entry.reason}`.toLowerCase().includes(q);
    });
  }, [logs, query, actorFilter]);

  const exportCsv = () => {
    const header = ["Timestamp", "Action", "Actor", "Target", "Reason"];
    const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = filtered.map((e) => [e.time, e.action, e.actor, e.target, e.reason].map(escape).join(","));
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `makao-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif text-[28px] font-medium text-ink-900">System Audit Log</h1>
            <p className="mt-1 text-sm text-ink-600">
              Append-only trail of FortPesa payments, KRA submissions, WhatsApp workflows, and admin actions.
            </p>
          </div>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={exportCsv}
            className="rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-mist-50 transition-colors hover:bg-teal-700 disabled:opacity-40 whitespace-nowrap"
          >
            Export CSV
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by action, target, or reason..."
            className="w-full max-w-sm rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
          />
          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">All actors</option>
            {actors.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        {loading && <DashboardLoading />}
        {error && <DashboardError message={error} />}

        {!loading && !error && (
          <ChartCard title="Audit Entries" description={`${filtered.length} matching event(s)`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-ink-500">
                    <th className="py-2.5 pr-4 font-medium">Timestamp</th>
                    <th className="py-2.5 pr-4 font-medium">Action</th>
                    <th className="py-2.5 pr-4 font-medium">Actor</th>
                    <th className="py-2.5 pr-4 font-medium">Target</th>
                    <th className="py-2.5 font-medium">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-500 whitespace-nowrap">{entry.time}</td>
                      <td className="py-3 pr-4 font-mono text-xs font-medium text-ink-900">{entry.action}</td>
                      <td className="py-3 pr-4 text-xs capitalize text-ink-700">{entry.actor}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-600">{entry.target}</td>
                      <td className="py-3 text-xs text-ink-700">{entry.reason}</td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-sm text-ink-500">
                        No audit entries match the current filter.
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
