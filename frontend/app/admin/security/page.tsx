"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import ChartCard from "@/components/ChartCard";

type SecurityCheck = {
  id: string;
  title: string;
  passed: boolean;
  detail: string;
  scope: "runtime" | "app" | "isolation" | "docker";
};

type SecurityBenchmark = {
  score: number;
  maxScore: number;
  environment: string;
  productionReady: boolean;
  checks: SecurityCheck[];
};

type IsolatedLandlord = {
  landlord_id: string;
  landlord_name: string;
  whatsapp_phone_number: string;
  whatsapp_phone_number_id: string;
  channel_id: number;
  key_fingerprint: string;
  status: string;
  environment: string;
};

export default function AdminSecurityPage() {
  const [benchmark, setBenchmark] = useState<SecurityBenchmark | null>(null);
  const [landlords, setLandlords] = useState<IsolatedLandlord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [landlordId, setLandlordId] = useState("");
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [whatsappPhoneNumberId, setWhatsappPhoneNumberId] = useState("");
  const [channelId, setChannelId] = useState("");
  const [fortpesaApiKey, setFortpesaApiKey] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/security", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Could not load security posture.");
      }
      const body = (await res.json()) as {
        benchmark: SecurityBenchmark;
        landlords: IsolatedLandlord[];
      };
      setBenchmark(body.benchmark);
      setLandlords(body.landlords);
      if (!landlordId && body.landlords.length > 0) {
        const first = body.landlords[0];
        setLandlordId(first.landlord_id);
        setWhatsappPhone(first.whatsapp_phone_number);
        setWhatsappPhoneNumberId(first.whatsapp_phone_number_id);
        setChannelId(String(first.channel_id));
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load security posture.");
    } finally {
      setLoading(false);
    }
  }, [landlordId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSelectLandlord = (id: string) => {
    setLandlordId(id);
    const found = landlords.find((l) => l.landlord_id === id);
    if (found) {
      setWhatsappPhone(found.whatsapp_phone_number);
      setWhatsappPhoneNumberId(found.whatsapp_phone_number_id);
      setChannelId(String(found.channel_id));
      setFortpesaApiKey("");
    }
  };

  const handleBind = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bind_credentials",
          landlordId,
          whatsappPhone,
          whatsappPhoneNumberId,
          channelId: Number(channelId),
          fortpesaApiKey: fortpesaApiKey || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.detail || "Credential binding rejected.");
        return;
      }
      setNotice("Updated unique 1:1 landlord WhatsApp & FortPesa binding.");
      setFortpesaApiKey("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif text-[28px] font-medium text-ink-900">Security Posture &amp; Isolation</h1>
            <p className="mt-1 text-sm text-ink-600">
              Live backend controls and tenant isolation; frontend-only mode does not estimate production readiness.
            </p>
          </div>
          {benchmark && (
            <div className="text-right">
              <p className="text-xs text-ink-500">Current Benchmark</p>
              <p
                className={cn(
                  "font-mono text-3xl font-semibold tabular-nums",
                  benchmark.productionReady ? "text-teal-700" : "text-rust-700",
                )}
              >
                {benchmark.score}/{benchmark.maxScore}
              </p>
              <p className="text-xs font-medium text-ink-600">
                {benchmark.productionReady
                  ? "Production gate ready"
                  : benchmark.environment === "production"
                    ? "Blocked below 10/10"
                    : "Production readiness not verified"}
              </p>
            </div>
          )}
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

        {benchmark && (
          <>
            <ChartCard
              title="10-Point Security Benchmark"
              description="Production checks are read from Django's security audit; controls not verifiable in frontend-only mode are marked as failed."
            >
              <div className="divide-y divide-border">
                {benchmark.checks.map((c) => (
                  <div key={c.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-medium text-ink-900">{c.title}</p>
                      <p className="mt-0.5 text-xs text-ink-600">{c.detail}</p>
                    </div>
                    <div className="flex items-center gap-4 text-xs sm:text-right">
                      <span className="uppercase tracking-wide text-ink-400">{c.scope}</span>
                      <span className={cn("font-mono font-semibold whitespace-nowrap", c.passed ? "text-teal-700" : "text-rust-700")}>
                        {c.passed ? "PASS (1/1)" : "FAIL (0/1)"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </ChartCard>

            <ChartCard
              title="1:1 Landlord ↔ WhatsApp ↔ FortPesa Isolation Matrix"
              description="Every landlord must hold a dedicated WhatsApp number, phone_number_id, FortPesa channel ID, and API key fingerprint."
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-ink-500">
                      <th className="py-2.5 pr-4 font-medium">Landlord</th>
                      <th className="py-2.5 pr-4 font-medium">Dedicated WhatsApp</th>
                      <th className="py-2.5 pr-4 font-medium">Phone Number ID</th>
                      <th className="py-2.5 pr-4 font-medium">FortPesa Channel</th>
                      <th className="py-2.5 pr-4 font-medium">Key Fingerprint</th>
                      <th className="py-2.5 text-right font-medium">Env</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {landlords.map((ll) => (
                      <tr key={ll.landlord_id}>
                        <td className="py-3 pr-4 font-medium text-ink-900">{ll.landlord_name}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-ink-800">{ll.whatsapp_phone_number}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-ink-600">{ll.whatsapp_phone_number_id}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-ink-800">#{ll.channel_id}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-teal-700">{ll.key_fingerprint}</td>
                        <td className="py-3 text-right text-xs capitalize text-ink-600">{ll.environment}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ChartCard>

            <ChartCard
              title="Bind or Test Unique Landlord Credentials"
              description="Try assigning another landlord's WhatsApp number, phone_number_id, or channel ID to confirm duplicate reuse is blocked with HTTP 409."
            >
              <form onSubmit={handleBind} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-ink-700">Landlord</label>
                  <select
                    value={landlordId}
                    onChange={(e) => handleSelectLandlord(e.target.value)}
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
                  >
                    {landlords.map((ll) => (
                      <option key={ll.landlord_id} value={ll.landlord_id}>
                        {ll.landlord_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700">Unique WhatsApp number</label>
                  <input
                    type="text"
                    required
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                    placeholder="+254790100001"
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-xs text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700">Unique phone_number_id</label>
                  <input
                    type="text"
                    required
                    value={whatsappPhoneNumberId}
                    onChange={(e) => setWhatsappPhoneNumberId(e.target.value)}
                    placeholder="wa-pnid-100001"
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-xs text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700">Unique FortPesa channel ID</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={channelId}
                    onChange={(e) => setChannelId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-xs text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700">Rotate FortPesa API key (optional)</label>
                  <input
                    type="password"
                    value={fortpesaApiKey}
                    onChange={(e) => setFortpesaApiKey(e.target.value)}
                    placeholder="pb_live_..."
                    className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-xs text-ink-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-mist-50 hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    {busy ? "Verifying uniqueness..." : "Save 1:1 binding"}
                  </button>
                </div>
              </form>
            </ChartCard>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
