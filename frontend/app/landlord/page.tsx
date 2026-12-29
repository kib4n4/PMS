"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatKES } from "@/lib/format";
import { useDashboardData } from "@/lib/use-dashboard-data";

import DashboardLayout from "@/components/DashboardLayout";
import { DashboardLoading, DashboardError } from "@/components/DashboardState";
import KPICard from "@/components/KPICard";
import ChartCard from "@/components/ChartCard";
import DashedRule from "@/components/DashedRule";
import DataTable from "@/components/DataTable";
import RoleActionBar, { type RoleAction } from "@/components/RoleActionBar";
import { BuildingIcon, UsersIcon, TrendingUpIcon, WrenchIcon } from "@/components/Icons";

type PaymentRow = { id: string; tenant: string; unit: string; amount: number; date: string };
type TicketRow = { id: string; unit: string; category: string; status: string; caretaker: string };
type MonthPoint = { month: string; rent: number; fees: number };
type UnitStatus = "vacant" | "occupied" | "maintenance";
type PropertySummary = {
  id: string;
  name: string;
  address: string;
  imageUrl: string;
  totalUnits: number;
  occupiedUnits: number;
};

type LandlordDashboardData = {
  kpis: {
    totalProperties: number;
    totalUnits: number;
    occupiedUnits: number;
    revenueMtd: number;
    feesMtd: number;
    openTickets: number;
  };
  properties?: PropertySummary[];
  occupancy: { occupied: number; vacant: number; maintenance: number; total: number };
  unitStatuses: UnitStatus[];
  monthlyData: MonthPoint[];
  recentPayments: PaymentRow[];
  maintenanceTickets: TicketRow[];
};

const landlordActions: RoleAction[] = [
  { label: "Invoices & PDF", href: "/landlord/invoices", variant: "primary" },
  { label: "WhatsApp Flows", href: "/landlord/whatsapp", variant: "secondary" },
  { label: "KRA Returns", href: "/landlord/kra", variant: "secondary" },
  { label: "Add property", href: "/landlord/properties/new", variant: "secondary" },
  { label: "Add unit", href: "/landlord/units/new", variant: "ghost" },
  { label: "Create lease", href: "/landlord/leases/new", variant: "ghost" },
  { label: "Send reminders", href: "/landlord/reminders", variant: "ghost" },
  { label: "Maintenance queue", href: "/landlord/maintenance", variant: "ghost" },
];

const statusText: Record<string, string> = {
  open: "text-rust-700 font-medium",
  assigned: "text-gold-700 font-medium",
  in_progress: "text-gold-700 font-medium",
  resolved: "text-teal-700 font-medium",
  reopened: "text-rust-700 font-medium",
};

export default function LandlordDashboard() {
  const { data, isLoading, error } = useDashboardData<LandlordDashboardData>("/api/dashboard/landlord");

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4">
          <div>
            <h1 className="font-serif text-[28px] font-medium text-ink-900">Landlord Dashboard</h1>
            <p className="mt-1 text-sm text-ink-600">
              Manage Nairobi properties, FortPesa STK &amp; Card collections, WhatsApp tenant flows, and KRA MRI returns.
            </p>
          </div>
          <RoleActionBar actions={landlordActions} />
        </div>

        {isLoading && <DashboardLoading />}
        {error && <DashboardError message={error} />}
        {data && <LandlordDashboardBody data={data} />}
      </div>
    </DashboardLayout>
  );
}

function LandlordDashboardBody({ data }: { data: LandlordDashboardData }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2">
          <KPICard
            variant="hero"
            title="Revenue this month"
            value={formatKES(data.kpis.revenueMtd)}
            subtitle={`Platform fee: ${formatKES(data.kpis.feesMtd)} via FortPesa (5%)`}
            accent="emerald"
            icon={<TrendingUpIcon className="h-6 w-6" />}
          />
        </div>
        <KPICard
          title="Properties"
          value={data.kpis.totalProperties}
          subtitle={`${data.kpis.totalUnits} unit${data.kpis.totalUnits === 1 ? "" : "s"}`}
          accent="blue"
          icon={<BuildingIcon className="h-6 w-6" />}
        />
        <KPICard
          title="Occupied"
          value={`${data.kpis.occupiedUnits}/${data.kpis.totalUnits}`}
          accent="blue"
          icon={<UsersIcon className="h-6 w-6" />}
        />
        <KPICard title="Open tickets" value={data.kpis.openTickets} accent="rose" icon={<WrenchIcon className="h-6 w-6" />} />
      </div>

      {data.properties && data.properties.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-medium text-ink-900">Your Properties</h2>
            <Link href="/landlord/leases/new" className="text-xs font-medium text-teal-700 hover:underline">
              Onboard or offboard tenants
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.properties.map((prop) => {
              const rate = prop.totalUnits > 0 ? Math.round((prop.occupiedUnits / prop.totalUnits) * 100) : 0;
              return (
                <div
                  key={prop.id}
                  className="overflow-hidden rounded-lg border border-border bg-white transition-shadow hover:shadow-md"
                >
                  <div className="relative h-44 w-full overflow-hidden bg-mist-100">
                    <img
                      src={prop.imageUrl}
                      alt={prop.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <h3 className="font-serif text-base font-medium text-ink-900">{prop.name}</h3>
                    <p className="mt-0.5 text-xs text-ink-500">{prop.address}</p>
                    <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs">
                      <span className="text-ink-600">
                        <strong className="font-mono font-medium tabular-nums text-ink-900">
                          {prop.occupiedUnits}/{prop.totalUnits}
                        </strong>{" "}
                        occupied
                      </span>
                      <span className="font-mono font-medium tabular-nums text-teal-700">{rate}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <DashedRule />

      <div className="grid gap-6 lg:grid-cols-3">
        <ChartCard
          title="Revenue vs Platform Fees"
          description="Monthly FortPesa rent collected and 5% platform fee slice"
          className="lg:col-span-2"
        >
          <RevenueChart data={data.monthlyData} />
        </ChartCard>
        <ChartCard title="Units" description={`${data.kpis.totalProperties} properties, ${data.kpis.totalUnits} total`}>
          <UnitTally statuses={data.unitStatuses} occupancy={data.occupancy} />
        </ChartCard>
      </div>

      <DashedRule />

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Recent FortPesa Payments">
          <DataTable
            columns={[
              { key: "id", header: "Ref" },
              { key: "tenant", header: "Tenant" },
              { key: "unit", header: "Unit" },
              { key: "amount", header: "Amount", render: (row: PaymentRow) => formatKES(row.amount) },
              { key: "date", header: "Date" },
            ]}
            data={data.recentPayments}
            empty={<p className="text-sm">No payments recorded yet.</p>}
          />
          <div className="mt-3 border-t border-border pt-3 text-right">
            <Link href="/landlord/invoices" className="text-xs font-medium text-teal-700 hover:underline">
              Open invoices &amp; receipt PDFs
            </Link>
          </div>
        </ChartCard>

        <ChartCard title="Maintenance Tickets">
          <DataTable
            columns={[
              { key: "id", header: "Ticket" },
              { key: "unit", header: "Unit" },
              { key: "category", header: "Category" },
              {
                key: "status",
                header: "Status",
                render: (row: TicketRow) => (
                  <span className={cn("text-xs capitalize", statusText[row.status] ?? "text-ink-700")}>
                    {row.status.replace("_", " ")}
                  </span>
                ),
              },
              { key: "caretaker", header: "Caretaker" },
            ]}
            data={data.maintenanceTickets}
            empty={<p className="text-sm">No maintenance tickets yet.</p>}
          />
          <div className="mt-3 border-t border-border pt-3 text-right">
            <Link href="/landlord/maintenance" className="text-xs font-medium text-teal-700 hover:underline">
              Manage maintenance queue
            </Link>
          </div>
        </ChartCard>
      </div>
    </>
  );
}

function RevenueChart({ data }: { data: MonthPoint[] }) {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const maxTotal = Math.max(1, ...data.map((d) => d.rent + d.fees));

  return (
    <div className="h-64 w-full">
      <div className="flex h-full items-end gap-2">
        {data.map((d) => {
          const rentH = (d.rent / maxTotal) * 100;
          const feeH = Math.max(d.fees > 0 ? 3 : 0, (d.fees / maxTotal) * 100);
          return (
            <div key={d.month} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-full w-full flex-col-reverse items-stretch overflow-hidden rounded-t">
                <div
                  className="w-full bg-teal-600 transition-[height] duration-700 ease-out"
                  style={{ height: grown ? `${rentH}%` : "0%" }}
                  title={`Rent: ${formatKES(d.rent)}`}
                />
                <div
                  className="w-full bg-gold-400 transition-[height] duration-700 ease-out"
                  style={{ height: grown ? `${feeH}%` : "0%", transitionDelay: "120ms" }}
                  title={`Platform fee: ${formatKES(d.fees)}`}
                />
              </div>
              <span className="text-xs text-ink-500">{d.month}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex items-center justify-center gap-6 text-xs text-ink-600">
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-sm bg-teal-600" />
          <span>Rent collected</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-sm bg-gold-400" />
          <span>Platform fee</span>
        </div>
      </div>
    </div>
  );
}

const statusColor: Record<UnitStatus, string> = {
  occupied: "bg-teal-600",
  vacant: "bg-mist-300",
  maintenance: "bg-gold-500",
};

function UnitTally({ statuses, occupancy }: { statuses: UnitStatus[]; occupancy: { occupied: number; vacant: number; maintenance: number; total: number } }) {
  if (statuses.length === 0) {
    return <p className="text-sm text-ink-500">No units on record yet.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10">
        {statuses.map((status, i) => (
          <span key={i} title={status} className={cn("aspect-square rounded-[2px]", statusColor[status])} />
        ))}
      </div>
      <div className="flex flex-col gap-2 text-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-teal-600" />
            <span className="text-ink-600">Occupied</span>
          </div>
          <span className="font-medium tabular-nums text-ink-900">{occupancy.occupied}</span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-gold-500" />
            <span className="text-ink-600">Maintenance</span>
          </div>
          <span className="font-medium tabular-nums text-ink-900">{occupancy.maintenance}</span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-mist-300" />
            <span className="text-ink-600">Vacant</span>
          </div>
          <span className="font-medium tabular-nums text-ink-900">{occupancy.vacant}</span>
        </div>
      </div>
    </div>
  );
}
