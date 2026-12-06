'use client';

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  Menu,
  X,
  LogOut,
  Shield,
  Building2,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { logout } from "@/app/(auth)/login/actions";
import { DimensionalIcon, DimensionalIconType } from "@/components/ui/dimensional-icon";

export interface AppShellUnitSwitcher {
  activeUnitId: string | null;
  canSwitchUnits: boolean;
  units: Array<{ id: string; unitName: string; unitCode: string }>;
}

interface NavItem {
  name: string;
  href: string;
  iconName: DimensionalIconType;
  adminOnly?: boolean;
  workerOnly?: boolean;
}

const navItems: NavItem[] = [
  { name: 'Dashboard', href: '/dashboard', iconName: 'activity' },
  { name: 'Generate QR', href: '/worker/qr', iconName: 'qr', workerOnly: true },
  { name: 'QR History', href: '/history', iconName: 'history' },
  { name: 'Master Data', href: '/admin/master-data', iconName: 'database', adminOnly: true },
  { name: 'Forms', href: '/admin/forms', iconName: 'document', adminOnly: true },
  { name: 'Users', href: '/admin/users', iconName: 'users', adminOnly: true },
  { name: 'Settings', href: '/admin/settings', iconName: 'settings', adminOnly: true },
];

export function Sidebar({
  userRole,
  isOpen,
  setIsOpen,
}: {
  userRole: string;
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
}) {
  const pathname = usePathname();
  const normalizedRole = (userRole || '').toUpperCase();
  const isAdmin = normalizedRole === 'ADMIN';
  const isWorker = normalizedRole === 'WORKER';

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, setIsOpen]);

  const visibleItems = navItems.filter((item) => {
    if (item.adminOnly && !isAdmin) return false;
    if (item.workerOnly && !isWorker) return false;
    return true;
  });

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#001840]/60 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "pt-sidebar",
          isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="h-0.5 w-full bg-gradient-to-r from-[#B8975A]/40 via-[#D9C59A] to-[#B8975A]/40 shrink-0" />

        {/* Brand Header */}
        <div className="flex h-[50px] shrink-0 items-center justify-between px-4 border-b border-white/10">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 group min-w-0"
            onClick={() => setIsOpen(false)}
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#102A71] to-[#001840] border border-[#B8975A]/70 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
              <Shield className="h-4 w-4 text-[#D9C59A]" />
            </div>

            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-extrabold tracking-wider text-white uppercase leading-tight truncate">
                PHARMATRACE
              </span>
              <span className="text-[9px] font-bold tracking-[0.14em] text-[#D9C59A] uppercase leading-tight truncate">
                GS1 Traceability
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white p-1 rounded-md hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Concise Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3.5 px-2.5 space-y-1" aria-label="Primary Navigation">
          {visibleItems.map((item) => {
            const isActive = pathname === item.href || pathname?.startsWith(item.href + '/');
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setIsOpen(false)}
                className={cn(
                  "group flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-all duration-150 relative border",
                  isActive
                    ? "bg-[#102A71] text-white border-[#B8975A]/50 shadow-[0_6px_18px_-4px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.16)]"
                    : "border-transparent text-slate-200 hover:text-white hover:bg-white/[0.07]"
                )}
              >
                <DimensionalIcon
                  name={item.iconName}
                  variant={isActive ? 'gold' : 'navy'}
                  size="sm"
                  className="shrink-0"
                />

                <span className={cn("font-semibold leading-tight flex-1 min-w-0 truncate", isActive ? "text-white" : "text-slate-100")}>
                  {item.name}
                </span>

                {isActive && (
                  <div className="w-1 h-4 rounded-full bg-[#D9C59A] shrink-0" />
                )}
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}

export function Topbar({
  userRole,
  onMenuClick,
  unitSwitcher,
}: {
  userRole: string;
  onMenuClick: () => void;
  unitSwitcher?: AppShellUnitSwitcher;
}) {
  const router = useRouter();
  const isAdmin = (userRole || '').toUpperCase() === 'ADMIN';
  const [optimisticUnitId, setOptimisticUnitId] = React.useState<string | null>(null);
  const [switchingUnit, setSwitchingUnit] = React.useState(false);

  const serverUnitId = unitSwitcher?.activeUnitId || unitSwitcher?.units[0]?.id || '';
  const selectedUnitId = switchingUnit && optimisticUnitId ? optimisticUnitId : serverUnitId;

  const handleGlobalUnitChange = async (nextUnitId: string) => {
    setOptimisticUnitId(nextUnitId);
    setSwitchingUnit(true);
    try {
      const res = await fetch('/api/protected/master-data/active-unit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unitId: nextUnitId }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setSwitchingUnit(false);
      setOptimisticUnitId(null);
    }
  };

  const activeUnitObj = unitSwitcher?.units.find((u) => u.id === selectedUnitId);

  return (
    <header className="pt-topbar flex items-center justify-between border-b border-[var(--color-border)] bg-white/95 backdrop-blur-md px-3.5 sm:px-5 lg:px-6 shadow-xs">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          className="text-[#001840] hover:text-[#8A6B32] p-1.5 -ml-1 rounded-md hover:bg-[var(--color-bg-secondary)] lg:hidden transition-colors cursor-pointer"
          aria-label="Open mobile menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <span className="hidden sm:inline-block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
          PharmaTrace Operations
        </span>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {unitSwitcher && unitSwitcher.units.length > 0 && (
          unitSwitcher.canSwitchUnits && unitSwitcher.units.length > 1 ? (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--color-bg-secondary)] border border-[var(--color-border)]">
              <Building2 className="h-3 w-3 text-[#8A6B32] shrink-0" />
              <select
                aria-label="Active Manufacturing Unit"
                disabled={switchingUnit}
                value={selectedUnitId}
                onChange={(e) => handleGlobalUnitChange(e.target.value)}
                className="bg-transparent text-[11px] font-semibold text-[#001840] focus:outline-none cursor-pointer max-w-[140px] sm:max-w-[180px] truncate"
              >
                {unitSwitcher.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitName} ({u.unitCode})
                  </option>
                ))}
              </select>
            </div>
          ) : activeUnitObj ? (
            <div
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)]"
              title={`${activeUnitObj.unitName} (${activeUnitObj.unitCode})`}
            >
              <Building2 className="h-3 w-3 text-[#8A6B32] shrink-0" />
              <span className="text-[10px] font-bold text-[#001840] whitespace-nowrap">
                {activeUnitObj.unitCode}
              </span>
            </div>
          ) : null
        )}

        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--color-bg-secondary)] border border-[var(--color-accent-border)]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B8975A] shrink-0" />
          <span className="text-[10px] font-bold text-[#001840] tracking-wider uppercase whitespace-nowrap">
            {isAdmin ? 'ADMINISTRATOR' : 'WORKER OPERATOR'}
          </span>
        </div>

        <div className="h-4 w-px bg-[var(--color-border)]" />

        <form action={logout}>
          <button
            type="submit"
            className="text-[11px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-error)] flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-[var(--color-error-bg)] transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </form>
      </div>
    </header>
  );
}

export function AppShell({
  children,
  userRole,
  unitSwitcher,
}: {
  children: React.ReactNode;
  userRole: string;
  unitSwitcher?: AppShellUnitSwitcher;
}) {
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(false);

  return (
    <div className="pt-app-shell">
      <Sidebar userRole={userRole} isOpen={isSidebarOpen} setIsOpen={setIsSidebarOpen} />
      <div className="pt-main-column">
        <Topbar
          userRole={userRole}
          onMenuClick={() => setIsSidebarOpen(true)}
          unitSwitcher={unitSwitcher}
        />
        <main className="pt-main-content">
          <div className="pt-main-inner">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
