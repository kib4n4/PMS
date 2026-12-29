"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import DashboardLayout from "@/components/DashboardLayout";
import ChartCard from "@/components/ChartCard";

type PropertyOption = { id: string; name: string; address: string };

const UNIT_TYPES = [
  { value: "single_room", label: "Single Room", defaultRent: "5500" },
  { value: "bedsitter", label: "Bedsitter", defaultRent: "8500" },
  { value: "studio", label: "Studio", defaultRent: "14500" },
  { value: "one_bedroom", label: "1 Bedroom", defaultRent: "22000" },
  { value: "two_bedroom", label: "2 Bedroom", defaultRent: "36000" },
  { value: "three_bedroom", label: "3 Bedroom", defaultRent: "52000" },
  { value: "house", label: "House / Villa", defaultRent: "95000" },
  { value: "commercial", label: "Shop / Commercial", defaultRent: "18000" },
];

export default function NewUnitPage() {
  const router = useRouter();
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [propertyId, setPropertyId] = useState("");
  const [unitType, setUnitType] = useState("bedsitter");
  const [label, setLabel] = useState("");
  const [monthlyRent, setMonthlyRent] = useState("8500");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/landlord/operations", { cache: "no-store" })
      .then((res) => res.json())
      .then((body) => {
        const list = (body.properties ?? []) as PropertyOption[];
        setProperties(list);
        if (list.length > 0) setPropertyId(list[0].id);
      })
      .catch(() => setError("Could not load properties."));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/landlord/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_unit", propertyId, unitType, label, monthlyRent: Number(monthlyRent) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Could not add unit.");
      setNotice(`Added Unit ${body.unit.label} (${UNIT_TYPES.find((t) => t.value === unitType)?.label ?? unitType}). Redirecting...`);
      setLabel("");
      setTimeout(() => router.push("/landlord"), 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add unit.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[28px] font-medium text-ink-900">Add Unit</h1>
            <p className="mt-1 text-sm text-ink-600">
              Add a bedsitter, studio, 1 bedroom, 2 bedroom, single room, shop, or family house.
            </p>
          </div>
          <Link href="/landlord" className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap">
            Back to dashboard
          </Link>
        </div>

        <ChartCard title="Unit Details">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <div className="rounded border border-rust-200 bg-rust-50 px-3 py-2 text-sm text-rust-800">{error}</div>}
            {notice && <div className="rounded border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800">{notice}</div>}

            <div>
              <label className="block text-xs font-medium text-ink-700">Property</label>
              <select
                required
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.address}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-ink-700">Unit type</label>
                <select
                  value={unitType}
                  onChange={(e) => {
                    const next = e.target.value;
                    setUnitType(next);
                    const preset = UNIT_TYPES.find((t) => t.value === next);
                    if (preset) setMonthlyRent(preset.defaultRent);
                  }}
                  className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
                >
                  {UNIT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-700">Unit label</label>
                <input
                  type="text"
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. BS4"
                  className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-sm uppercase text-ink-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-700">Monthly rent (KES)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={monthlyRent}
                  onChange={(e) => setMonthlyRent(e.target.value)}
                  className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-sm tabular-nums text-ink-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Link
                href="/landlord"
                className="rounded-md border border-border px-4 py-2 text-xs font-medium text-ink-700 hover:bg-mist-100 whitespace-nowrap"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving || !propertyId}
                className="rounded-md bg-teal-600 px-4 py-2 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
              >
                {saving ? "Saving..." : "Add unit"}
              </button>
            </div>
          </form>
        </ChartCard>
      </div>
    </DashboardLayout>
  );
}
