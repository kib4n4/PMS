"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import DashboardLayout from "@/components/DashboardLayout";
import ChartCard from "@/components/ChartCard";

export default function NewPropertyPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/landlord/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_property", name, address }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || "Could not add property.");
      setNotice(`Added ${body.property.name}. Redirecting to your portfolio...`);
      setName("");
      setAddress("");
      setTimeout(() => router.push("/landlord"), 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add property.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[28px] font-medium text-ink-900">Add Property</h1>
            <p className="mt-1 text-sm text-ink-600">Register a residential or mixed-use property under your Makao portfolio.</p>
          </div>
          <Link href="/landlord" className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap">
            Back to dashboard
          </Link>
        </div>

        <ChartCard title="Property Details">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <div className="rounded border border-rust-200 bg-rust-50 px-3 py-2 text-sm text-rust-800">{error}</div>}
            {notice && <div className="rounded border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800">{notice}</div>}

            <div>
              <label className="block text-xs font-medium text-ink-700">Property name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Riverside Gardens"
                className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700">Address / neighborhood</label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. Riverside Drive, Nairobi"
                className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:border-teal-600 focus:outline-none"
              />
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
                disabled={saving}
                className="rounded-md bg-teal-600 px-4 py-2 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
              >
                {saving ? "Saving..." : "Create property"}
              </button>
            </div>
          </form>
        </ChartCard>
      </div>
    </DashboardLayout>
  );
}
