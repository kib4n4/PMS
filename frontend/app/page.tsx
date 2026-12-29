"use client";

import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";

const PROPERTIES = [
  {
    name: "Kasarani Court",
    location: "Seasons Rd, Kasarani",
    units: "Bedsitters, Studio & Single Room",
    rent: "From KES 5,500 / mo",
    image: "/images/property_kasarani_bedsitters_1798542059253.jpg",
  },
  {
    name: "Roysambu Terrace",
    location: "Lumumba Dr, Roysambu",
    units: "Studios, 1BR & Ground Shop",
    rent: "From KES 14,500 / mo",
    image: "/images/property_roysambu_studios_1798542059648.jpg",
  },
  {
    name: "South B Flats",
    location: "Mukoma Rd, South B",
    units: "1 Bedroom & 2 Bedroom Flats",
    rent: "From KES 25,000 / mo",
    image: "/images/property_southb_flats_1798542060160.jpg",
  },
  {
    name: "Kilimani Heights",
    location: "Argwings Kodhek Rd, Nairobi",
    units: "1BR, 2BR & 3BR Apartments",
    rent: "From KES 45,000 / mo",
    image: "/images/property_kilimani_heights_1798540828379.jpg",
  },
  {
    name: "Westlands Court",
    location: "Waiyaki Way, Nairobi",
    units: "Studios, 2BR & 3BR Units",
    rent: "From KES 32,000 / mo",
    image: "/images/property_westlands_court_1798540828525.jpg",
  },
  {
    name: "Lavington Villas",
    location: "James Gichuru Rd, Nairobi",
    units: "Houses & 3BR Townhouses",
    rent: "From KES 95,000 / mo",
    image: "/images/property_lavington_villas_1798540828602.jpg",
  },
];

const WORKSPACES = [
  { href: "/admin", label: "Admin Console", summary: "Arrears aging, FortPesa channel approvals, platform fee reconciliation, KRA readiness, and audit log." },
  { href: "/landlord", label: "Landlord Portal", summary: "Properties, invoices & receipts PDFs, FortPesa fee settlement, KRA MRI filings, and WhatsApp onboarding." },
  { href: "/landlord/whatsapp", label: "WhatsApp Workflows", summary: "End-to-end tenant payment journey with STK Push, card checkout, arrears alerts, and landlord onboarding." },
  { href: "/reseller", label: "Reseller", summary: "Referred landlord portfolios, commission rules, and payout tracking." },
  { href: "/investor", label: "Investor", summary: "Revenue-share agreements, gross fee trends, and disbursement history." },
  { href: "/caretaker", label: "Caretaker", summary: "Assigned properties, maintenance ticket queue, and resolution tracking." },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-mist-50 text-ink-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface-50/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <BrandMark />
            <span className="font-serif text-xl font-medium tracking-tight text-ink-900">Makao</span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-ink-600 md:flex" aria-label="Primary">
            <a href="#platform" className="transition-colors hover:text-ink-900 whitespace-nowrap shrink-0">Platform</a>
            <a href="#whatsapp" className="transition-colors hover:text-ink-900 whitespace-nowrap shrink-0">WhatsApp</a>
            <a href="#properties" className="transition-colors hover:text-ink-900 whitespace-nowrap shrink-0">Properties</a>
            <a href="#workspaces" className="transition-colors hover:text-ink-900 whitespace-nowrap shrink-0">Workspaces</a>
          </nav>

          <div className="shrink-0">
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-500 whitespace-nowrap shrink-0"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Split */}
        <section className="mx-auto max-w-7xl px-6 pb-10 pt-10 lg:px-8 lg:pb-14 lg:pt-14">
          <div className="grid items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-5">
              <p className="text-xs font-medium text-teal-700">Bedsitters · Studios · 1BR · 2BR · Houses · Shops</p>
              <h1 className="mt-3 font-serif text-[clamp(2.4rem,4.2vw,3.6rem)] font-medium leading-[1.06] tracking-tight text-ink-900 [text-wrap:balance]">
                Built for every Kenyan rental, from bedsitters to villas.
              </h1>
              <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-ink-600">
                Manage Kasarani bedsitters, Roysambu studios, 1BR and 2BR flats, shops, and family homes with strict 1:1 landlord isolation (one WhatsApp number and one FortPesa key per landlord), standardized PDF invoices and receipts, and KRA 7.5% MRI returns.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center rounded-md bg-teal-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-500 whitespace-nowrap"
                >
                  Open workspace
                </Link>
                <a
                  href="#whatsapp"
                  className="inline-flex items-center justify-center text-sm font-medium text-ink-700 underline decoration-border underline-offset-4 transition-colors hover:text-teal-700 hover:decoration-teal-600 whitespace-nowrap"
                >
                  Explore WhatsApp journey
                </a>
              </div>
            </div>

            <div className="relative min-h-[320px] overflow-hidden rounded-xl bg-ink-900 lg:col-span-7">
              <img
                src="/images/hero_nairobi_apartments_1798540828221.jpg"
                alt="Modern residential apartment complex in Nairobi at golden hour"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink-900/70 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-3 text-mist-50">
                <div>
                  <p className="font-serif text-lg font-medium">Kilimani · Westlands · Lavington</p>
                  <p className="text-xs text-mist-200">Unified ledger across landlords, tenants, resellers, investors, and caretakers</p>
                </div>
                <p className="font-mono text-xs tabular-nums text-mist-100">FortPesa v1 · STK &amp; Card</p>
              </div>
            </div>
          </div>

          {/* 4-column Proof Strip below Hero */}
          <div className="mt-8 grid gap-6 border-y border-border py-6 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="font-serif text-3xl font-medium tabular-nums text-ink-900">1:1:1</p>
              <p className="mt-1 text-xs text-ink-600">One landlord per dedicated WhatsApp number per FortPesa API key</p>
            </div>
            <div>
              <p className="font-serif text-3xl font-medium tabular-nums text-ink-900">10/10</p>
              <p className="mt-1 text-xs text-ink-600">Automated startup security gate blocks unsafe production Docker boots</p>
            </div>
            <div>
              <p className="font-serif text-3xl font-medium tabular-nums text-ink-900">7.5%</p>
              <p className="mt-1 text-xs text-ink-600">Per-landlord KRA Monthly Rental Income tax and PDF invoices/receipts</p>
            </div>
            <div>
              <p className="font-serif text-3xl font-medium tabular-nums text-ink-900">All Units</p>
              <p className="mt-1 text-xs text-ink-600">Single rooms, bedsitters, studios, 1BR, 2BR, 3BR, shops &amp; houses</p>
            </div>
          </div>
        </section>

        {/* Core Capabilities — Asymmetric Bento */}
        <section id="platform" className="mx-auto max-w-7xl px-6 py-14 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-teal-700">How Makao works</p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-ink-900 [text-wrap:balance]">
              Every shilling tracked from invoice to KRA return.
            </h2>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface p-7 lg:col-span-2">
              <p className="text-xs font-medium text-ink-500">01. FortPesa Collections &amp; Platform Fees</p>
              <h3 className="mt-2 font-serif text-2xl font-medium text-ink-900">
                STK Push and card payments on one audited rail.
              </h3>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-600">
                Tenants settle rent invoices through M-Pesa STK Push or hosted card checkout powered exclusively by FortPesa. Each confirmed payment calculates the 5% platform fee automatically, reconciled in real time and billed through the platform&apos;s own FortPesa channel.
              </p>
              <div className="mt-6 grid gap-4 border-t border-border pt-5 sm:grid-cols-3">
                <div>
                  <p className="font-mono text-sm font-semibold tabular-nums text-ink-900">POST /payments/stk</p>
                  <p className="mt-1 text-xs text-ink-600">Whole-KES M-Pesa prompt with idempotency key</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-semibold tabular-nums text-ink-900">Card Checkout</p>
                  <p className="mt-1 text-xs text-ink-600">Hosted FortPesa link sent via portal or WhatsApp</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-semibold tabular-nums text-ink-900">HMAC Webhooks</p>
                  <p className="mt-1 text-xs text-ink-600">Cryptographically verified callbacks fail closed</p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface p-7">
              <p className="text-xs font-medium text-ink-500">02. KRA MRI Tax Compliance</p>
              <h3 className="mt-2 font-serif text-xl font-medium text-ink-900">
                Per-landlord 7.5% monthly returns.
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-ink-600">
                Configure each landlord&apos;s KRA PIN once. Makao aggregates confirmed FortPesa payments per period, computes the 7.5% Monthly Rental Income tax due, and records the KRA acknowledgement reference directly on the ledger.
              </p>
            </div>
          </div>
        </section>

        {/* WhatsApp Customer Journey Spotlight */}
        <section id="whatsapp" className="border-y border-border bg-surface-100 py-14">
          <div className="mx-auto grid max-w-7xl items-stretch gap-10 px-6 lg:grid-cols-12 lg:px-8">
            <div className="relative min-h-[300px] overflow-hidden rounded-xl bg-ink-900 lg:col-span-6">
              <img
                src="/images/whatsapp_tenant_lifestyle_1798540828824.jpg"
                alt="Kenyan resident checking rent invoice on WhatsApp from a sunlit Nairobi apartment"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-medium text-teal-700">03. Complete WhatsApp Journey</p>
              <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-ink-900 [text-wrap:balance]">
                Tenants pay rent and landlords manage leases from WhatsApp.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-ink-600">
                No extra app downloads required. Tenants reply with a number to check invoices, view aging arrears, trigger a FortPesa STK Push or card link, receive their standardized receipt PDF, or open a maintenance ticket.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-ink-600">
                Landlords onboard new tenants into vacant units and offboard departing tenants right inside WhatsApp—ending the lease and freeing the unit while preserving the tenant&apos;s user account in the system for historical records and future re-leasing.
              </p>
              <div className="mt-6">
                <Link
                  href="/login?next=/landlord/whatsapp"
                  className="inline-flex items-center justify-center rounded-md bg-ink-900 px-5 py-2.5 text-sm font-medium text-mist-50 transition-colors hover:bg-ink-800 whitespace-nowrap"
                >
                  Open WhatsApp workflows
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Featured Properties Showcase */}
        <section id="properties" className="mx-auto max-w-7xl px-6 py-14 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-teal-700">Managed portfolio</p>
              <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-ink-900">
                Residential properties on Makao
              </h2>
            </div>
            <Link href="/login?next=/landlord" className="text-sm font-medium text-teal-700 underline underline-offset-4 hover:text-teal-600 whitespace-nowrap">
              Manage properties
            </Link>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {PROPERTIES.map((prop) => (
              <article key={prop.name} className="overflow-hidden rounded-xl border border-border bg-surface">
                <div className="aspect-[4/3] overflow-hidden bg-mist-200">
                  <img
                    src={prop.image}
                    alt={`${prop.name} in ${prop.location}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5">
                  <h3 className="font-serif text-xl font-medium text-ink-900">{prop.name}</h3>
                  <p className="mt-1 text-xs text-ink-600">{prop.location}</p>
                  <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-ink-600">
                    <span>{prop.units}</span>
                    <span className="font-mono font-medium tabular-nums text-ink-900">{prop.rent}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Role Workspaces */}
        <section id="workspaces" className="border-t border-border bg-surface-100 py-14">
          <div className="mx-auto max-w-7xl px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-teal-700">Role-based access</p>
              <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-ink-900">
                Dedicated dashboards for every stakeholder.
              </h2>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {WORKSPACES.map((ws) => (
                <Link
                  key={ws.href}
                  href={`/login?next=${encodeURIComponent(ws.href)}`}
                  className="group rounded-xl border border-border bg-surface p-6 transition-colors hover:border-teal-600"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-xl font-medium text-ink-900 group-hover:text-teal-700">
                      {ws.label}
                    </h3>
                    <span className="text-xs font-medium text-teal-700">Open</span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-ink-600">{ws.summary}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface-50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-ink-500 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-6 w-6" />
            <span className="font-serif text-base font-medium text-ink-900">Makao</span>
            <span aria-hidden="true">·</span>
            <span>Nairobi, Kenya</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-ink-900">Sign in</Link>
            <a href="#platform" className="hover:text-ink-900">FortPesa Billing</a>
            <a href="#whatsapp" className="hover:text-ink-900">WhatsApp Workflows</a>
            <span>© {new Date().getFullYear()} Makao Property Management</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
