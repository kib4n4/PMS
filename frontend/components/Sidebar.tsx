"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { cn } from "@/lib/utils";
import { Role, useAuth } from "@/lib/auth-context";
import { BrandMark } from "@/components/BrandMark";
import { BuildingIcon, ShieldIcon, TrendingUpIcon, UsersIcon, WrenchIcon, ClipboardListIcon } from "@/components/Icons";

type NavItem = {
  href: string;
  label: string;
  icon: (props: { className?: string }) => JSX.Element;
  roles?: Role[];
  superAdminOnly?: boolean;
  alwaysVisible?: boolean;
};

const navItems: NavItem[] = [
  { href: "/", label: "Landing", icon: HomeIcon, alwaysVisible: true },
  { href: "/landlord", label: "Landlord", icon: BuildingIcon, roles: ["landlord"] },
  { href: "/landlord/invoices", label: "Invoices & PDF", icon: ClipboardListIcon, roles: ["landlord"] },
  { href: "/landlord/whatsapp", label: "WhatsApp Flows", icon: MessageIcon, roles: ["landlord"] },
  { href: "/landlord/kra", label: "KRA Returns", icon: TaxIcon, roles: ["landlord"] },
  { href: "/reseller", label: "Reseller", icon: UsersIcon, roles: ["reseller"] },
  { href: "/investor", label: "Investor", icon: TrendingUpIcon, roles: ["investor"] },
  { href: "/caretaker", label: "Caretaker", icon: WrenchIcon, roles: ["caretaker"] },
  { href: "/admin", label: "Admin Console", icon: ShieldIcon, superAdminOnly: true },
  { href: "/admin/security", label: "Security & Isolation", icon: ShieldIcon, superAdminOnly: true },
  { href: "/admin/onboarding", label: "FortPesa Setup", icon: KeyIcon, superAdminOnly: true },
  { href: "/admin/reconciliation", label: "Fee & Payouts", icon: TrendingUpIcon, superAdminOnly: true },
  { href: "/admin/users", label: "Users & Tenants", icon: UsersIcon, superAdminOnly: true },
  { href: "/admin/audit", label: "Audit Log", icon: ClipboardListIcon, superAdminOnly: true },
];

function isVisible(item: NavItem, role: Role | null, isSuperAdmin: boolean): boolean {
  if (isSuperAdmin) return true;
  if (item.alwaysVisible) return true;
  if (item.superAdminOnly) return false;
  return !!role && (item.roles ?? []).includes(role);
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, role, isSuperAdmin, logout } = useAuth();

  const visibleItems = navItems.filter((item) => isVisible(item, role, isSuperAdmin));

  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col bg-ink-900 text-mist-100">
      <Link href="/" className="flex h-16 items-center gap-3 border-b border-ink-800 px-5">
        <BrandMark inverted />
        <span className="font-serif text-xl font-medium tracking-tight text-mist-50 whitespace-nowrap">Makao</span>
      </Link>

      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Main navigation">
        {visibleItems.map((item) => {
          const isExactParent = item.href === "/landlord" || item.href === "/admin" || item.href === "/";
          const isActive = isExactParent ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap",
                isActive
                  ? "bg-teal-600 text-white"
                  : "text-mist-300 hover:bg-ink-800 hover:text-mist-50",
              )}
            >
              <item.icon className={cn("h-4 w-4 shrink-0", isActive ? "text-white" : "text-mist-400")} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-ink-800 p-4">
        <div className="flex items-center gap-3 rounded-md bg-ink-800/70 p-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-600/20 text-xs font-semibold text-teal-300">
            {(user?.first_name?.[0] ?? user?.username?.[0] ?? "M").toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-mist-100">{user?.username ?? "…"}</p>
            <p className="truncate text-xs text-mist-400 capitalize">
              {isSuperAdmin ? "Super Admin" : role ?? ""}
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.push("/login");
            }}
            className="shrink-0 text-xs font-medium text-mist-300 transition-colors hover:text-white whitespace-nowrap"
          >
            Log out
          </button>
        </div>
      </div>
    </aside>
  );
}

function HomeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5M5 9.5V20h14V9.5" />
    </svg>
  );
}

function MessageIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 5h16v11H8l-4 4V5z" />
    </svg>
  );
}

function TaxIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6M9 16h3" />
    </svg>
  );
}

function KeyIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
      <circle cx="8" cy="12" r="4" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 12h9M18 12v3M21 12v2" />
    </svg>
  );
}
