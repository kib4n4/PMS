"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import ChartCard from "@/components/ChartCard";

type TicketItem = {
  id: string;
  unit_label: string;
  property_name: string;
  tenant_name: string;
  category: string;
  description: string;
  status: string;
  caretaker_name: string | null;
  created_at: string;
  resolved_at: string | null;
};

const statusColor: Record<string, string> = {
  open: "text-rust-700 font-medium",
  assigned: "text-gold-700 font-medium",
  in_progress: "text-gold-700 font-medium",
  resolved: "text-teal-700 font-medium",
};

export default function LandlordMaintenancePage() {
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/landlord/operations", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load maintenance tickets.");
      const body = (await res.json()) as { tickets: TicketItem[] };
      setTickets(body.tickets);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load maintenance tickets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markResolved = async (ticket: TicketItem) => {
    setBusyId(ticket.id);
    setNotice(null);
    try {
      const res = await fetch("/api/landlord/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resolve_ticket", ticketId: ticket.id }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Could not resolve ticket.");
      setNotice(`Marked ticket ${ticket.id} (${ticket.property_name} · ${ticket.unit_label}) resolved.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resolve ticket.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-[28px] font-medium text-ink-900">Maintenance Queue</h1>
          <p className="mt-1 text-sm text-ink-600">
            Track issues logged by tenants via WhatsApp or caretakers and mark completed work resolved.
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

        {!loading && !error && (
          <ChartCard title="All Tickets" description={`${tickets.filter((t) => t.status !== "resolved").length} open · ${tickets.length} total`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-ink-500">
                    <th className="py-2.5 pr-4 font-medium">Ticket</th>
                    <th className="py-2.5 pr-4 font-medium">Unit / Tenant</th>
                    <th className="py-2.5 pr-4 font-medium">Category &amp; Issue</th>
                    <th className="py-2.5 pr-4 font-medium">Caretaker</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {tickets.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-700">{t.id}</td>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-ink-900">
                          {t.property_name} · {t.unit_label}
                        </p>
                        <p className="text-xs text-ink-500">{t.tenant_name}</p>
                      </td>
                      <td className="py-3 pr-4 max-w-xs">
                        <p className="text-xs font-medium text-ink-800">{t.category}</p>
                        <p className="mt-0.5 text-xs text-ink-600">{t.description}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-ink-700">{t.caretaker_name ?? "Unassigned"}</td>
                      <td className={cn("py-3 pr-4 text-xs capitalize", statusColor[t.status] ?? "text-ink-700")}>
                        {t.status.replace("_", " ")}
                      </td>
                      <td className="py-3 text-right">
                        {t.status === "resolved" ? (
                          <span className="text-xs text-ink-400">Done</span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === t.id}
                            onClick={() => markResolved(t)}
                            className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
                          >
                            {busyId === t.id ? "Updating..." : "Mark Resolved"}
                          </button>
                        )}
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
