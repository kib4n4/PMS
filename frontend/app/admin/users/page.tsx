"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
type Role = "admin" | "landlord" | "tenant" | "reseller" | "investor" | "caretaker";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import ChartCard from "@/components/ChartCard";

type DirectoryUser = {
  id: string;
  username: string;
  phone_number: string;
  role: Role;
  first_name: string;
  last_name: string;
  active: boolean;
  is_phone_verified: boolean;
  created_at: string;
  retained_after_offboard?: boolean;
  activeLease: string | null;
  terminatedLeaseCount: number;
};

const ROLES: Role[] = ["admin", "landlord", "tenant", "reseller", "investor", "caretaker"];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load user directory.");
      const body = (await res.json()) as { users: DirectoryUser[] };
      setUsers(body.users);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load user directory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runAction = async (userId: string, payload: Record<string, unknown>, message: string) => {
    setBusyId(userId);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Could not update user.");
      await load();
      setNotice(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update user.");
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === "retained" && !u.retained_after_offboard) return false;
      if (roleFilter !== "all" && roleFilter !== "retained" && u.role !== roleFilter) return false;
      if (!q) return true;
      return `${u.first_name} ${u.last_name} ${u.username} ${u.phone_number}`.toLowerCase().includes(q);
    });
  }, [users, query, roleFilter]);

  const retainedCount = users.filter((u) => u.retained_after_offboard).length;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-[28px] font-medium text-ink-900">Users &amp; Retained Tenants</h1>
          <p className="mt-1 text-sm text-ink-600">
            Offboarded tenants stay in this directory with lease history intact for audit compliance and fast re-leasing.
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

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, username, or phone..."
            className="w-full max-w-xs rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
          />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">All roles ({users.length})</option>
            <option value="retained">Retained after offboard ({retainedCount})</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r.charAt(0).toUpperCase() + r.slice(1)}
              </option>
            ))}
          </select>
        </div>

        {loading && <DashboardLoading />}
        {error && <DashboardError message={error} />}

        {!loading && !error && (
          <ChartCard title="Account Directory" description={`${filtered.length} account(s) shown · ${retainedCount} retained offboarded tenant(s)`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-ink-500">
                    <th className="py-2.5 pr-4 font-medium">User</th>
                    <th className="py-2.5 pr-4 font-medium">Phone</th>
                    <th className="py-2.5 pr-4 font-medium">Role</th>
                    <th className="py-2.5 pr-4 font-medium">Lease History</th>
                    <th className="py-2.5 pr-4 font-medium">Account Status</th>
                    <th className="py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-ink-900">
                          {u.first_name} {u.last_name}
                        </p>
                        <p className="font-mono text-xs text-ink-500">@{u.username}</p>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-700">{u.phone_number}</td>
                      <td className="py-3 pr-4">
                        <select
                          value={u.role}
                          disabled={busyId === u.id}
                          onChange={(e) =>
                            runAction(
                              u.id,
                              { action: "change_user_role", userId: u.id, role: e.target.value },
                              `Updated ${u.username} role to ${e.target.value}.`,
                            )
                          }
                          className="rounded border border-border bg-white px-2 py-1 text-xs capitalize text-ink-800 focus:border-teal-600 focus:outline-none"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        {u.activeLease ? (
                          <span className="text-ink-800">{u.activeLease}</span>
                        ) : u.retained_after_offboard ? (
                          <span className="font-medium text-gold-700">
                            Retained after offboard ({u.terminatedLeaseCount} past lease{u.terminatedLeaseCount === 1 ? "" : "s"})
                          </span>
                        ) : (
                          <span className="text-ink-400">—</span>
                        )}
                      </td>
                      <td className={cn("py-3 pr-4 text-xs font-medium", u.active ? "text-teal-700" : "text-rust-700")}>
                        {u.active ? "Active" : "Suspended"}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() =>
                            runAction(
                              u.id,
                              { action: "toggle_user_active", userId: u.id },
                              `${u.username} ${u.active ? "suspended" : "reactivated"}.`,
                            )
                          }
                          className={cn(
                            "rounded-md border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap",
                            u.active
                              ? "border-rust-200 text-rust-700 hover:bg-rust-50"
                              : "border-teal-200 text-teal-700 hover:bg-teal-50",
                          )}
                        >
                          {u.active ? "Suspend" : "Reactivate"}
                        </button>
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
