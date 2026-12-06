import { AuthorizationService } from '@/lib/auth/AuthorizationService';
import { QRHistoryService } from '@/services/history/history.service';
import { SSCCService } from '@/services/sscc/sscc.service';
import { MasterDataService } from '@/services/master-data/master-data.service';
import { readActiveUnitCookie } from '@/lib/master-data/active-unit-cookie';
import { createClient } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { QrCode, ArrowRight, ShieldCheck, Database, History, Cpu } from 'lucide-react';
import Link from 'next/link';
import { RecentRecordsClient } from '@/components/dashboard/recent-records-client';
import { DimensionalIcon } from '@/components/ui/dimensional-icon';

export default async function DashboardPage() {
  const user = await AuthorizationService.getCurrentUser();
  if (!user) return null;

  const isAdmin = user.roleId === 'ADMIN';
  const isWorker = user.roleId === 'WORKER';

  // Fetch genuine operational counts & active configuration (fail-safe)
  const supabase = await createClient();

  const [historyResult, ssccResult, unitAccessResult, formsResult] = await Promise.allSettled([
    QRHistoryService.getHistory(user.id, { page: 1, pageSize: 1 }),
    SSCCService.getActiveConfiguration(),
    MasterDataService.getUserUnitAccess(user),
    supabase.from('forms').select('id, name', { count: 'exact' }).limit(1),
  ]);

  const qrTotal =
    historyResult.status === 'fulfilled' ? historyResult.value.total : null;
  const ssccConfig =
    ssccResult.status === 'fulfilled' ? ssccResult.value : null;
  const unitAccess =
    unitAccessResult.status === 'fulfilled' ? unitAccessResult.value : null;
  const formRows =
    formsResult.status === 'fulfilled' && !formsResult.value.error
      ? (formsResult.value.data as Array<{ id: string; name: string }> | null)
      : null;
  const formCount =
    formsResult.status === 'fulfilled' && !formsResult.value.error
      ? formsResult.value.count
      : null;

  let assignedUnitSummary: string | null = null;
  let authorizedUnitNames: string[] = [];
  if (unitAccess?.authorizedUnitIds?.length) {
    try {
      const { data: unitRows } = await (supabase
        .from('units')
        .select('id, unit_name, unit_code')
        .in('id', unitAccess.authorizedUnitIds)
        .eq('is_active', true)
        .order('unit_name', { ascending: true }) as unknown as Promise<{
          data: Array<{ id: string; unit_name: string; unit_code: string }> | null;
        }>);
      const rows = unitRows || [];
      authorizedUnitNames = rows.map((u) => `${u.unit_name} (${u.unit_code})`);

      const cookieUnit = await readActiveUnitCookie();
      const validCookie =
        Boolean(cookieUnit) &&
        rows.some((u) => u.id === cookieUnit) &&
        (isAdmin || unitAccess.canSwitchUnits || unitAccess.defaultUnitId === cookieUnit);
      const activeUnitRow =
        (validCookie ? rows.find((u) => u.id === cookieUnit) : null) ||
        rows.find((u) => u.id === unitAccess.defaultUnitId) ||
        rows[0];

      if (activeUnitRow) {
        assignedUnitSummary =
          rows.length > 1
            ? `${activeUnitRow.unit_name} (${activeUnitRow.unit_code}) • ${rows.length} authorized`
            : `${activeUnitRow.unit_name} (${activeUnitRow.unit_code})`;
      }
    } catch {
      assignedUnitSummary = null;
    }
  }

  return (
    <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
      <PageHeader
        eyebrow={isAdmin ? 'ADMINISTRATION OVERVIEW' : 'OPERATIONAL OVERVIEW'}
        title="Dashboard"
        description={
          isAdmin
            ? 'Overview of serialization records, GS1 SSCC settings, schemas, and active personnel context.'
            : 'Overview of generated QR records, GS1 unit configuration, and active shift context.'
        }
        icon="activity"
        iconVariant="gold"
      >
        {isAdmin && (
          <Button asChild variant="gold" size="sm">
            <Link href="/admin/forms">
              <Database className="h-3.5 w-3.5" />
              <span>Manage Schemas</span>
            </Link>
          </Button>
        )}
      </PageHeader>

      {/* 3 Operational Metric Cards Backed by Real Data */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <StatCard
          title="QR Serialization"
          value={qrTotal !== null ? qrTotal : '—'}
          subtitle={
            qrTotal !== null
              ? isAdmin
                ? 'Total generated traceability records'
                : 'Your generated traceability records'
              : 'Record count unavailable'
          }
          icon="qr"
          iconVariant="navy"
        />

        <StatCard
          title="Logistics Units"
          value={ssccConfig ? `Prefix ${ssccConfig.gs1_company_prefix}` : 'Not Configured'}
          subtitle={
            ssccConfig
              ? `SSCC Extension Digit ${ssccConfig.extension_digit}`
              : 'Configure GS1 prefix in Settings'
          }
          icon="sscc"
          iconVariant="royal"
        />

        <StatCard
          title="Audit Governance"
          value={formCount !== null ? formCount : '—'}
          subtitle={
            formCount === 1 && formRows?.[0]?.name
              ? formRows[0].name
              : formCount !== null
                ? 'Active traceability schemas'
                : 'Schema count unavailable'
          }
          icon="shield"
          iconVariant="gold"
        />
      </div>

      {/* Operations Quick Action & Session Context */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <section className="lg:col-span-2 bg-[#001840] text-white surface-navy-3d rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="relative z-10 space-y-2 max-w-xl">
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              Traceability Operations
            </h2>
            <p className="text-slate-200 text-xs leading-relaxed">
              {isWorker
                ? 'Generate GS1 Product Reference Codes, SSCC-18 identifiers, container records, and print labels.'
                : 'Manage master data, traceability form schemas, operator clearances, and GS1 settings.'}
            </p>
          </div>

          <div className="relative z-10 pt-3.5 border-t border-white/15 flex flex-wrap gap-2.5 items-center">
            {isWorker ? (
              <Button asChild variant="gold" size="default">
                <Link href="/worker/qr">
                  <QrCode className="h-3.5 w-3.5" />
                  <span>Generate QR &amp; SSCC</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            ) : (
              <Button asChild variant="gold" size="default">
                <Link href="/admin/settings">
                  <Cpu className="h-3.5 w-3.5" />
                  <span>Configure GS1 Architecture</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
          </div>
        </section>

        <Card className="flex flex-col justify-between overflow-hidden">
          <CardHeader className="py-3 px-4 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-secondary)]">
            <CardTitle className="text-[11px] font-bold text-[#001840] flex items-center gap-2 uppercase tracking-wider">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent-accessible)] shrink-0" />
              <span>Operational Session Context</span>
            </CardTitle>
          </CardHeader>

          <CardContent className="p-4 space-y-2 text-xs flex-1 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border-subtle)]">
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-[9.5px] uppercase tracking-wider font-bold text-[var(--color-text-muted)]">
                  Operator
                </span>
                <span className="font-semibold text-[11px] text-[#001840] break-all mt-0.5">
                  {user.email}
                </span>
              </div>
              <DimensionalIcon name="users" variant="navy" size="sm" />
            </div>

            <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border-subtle)]">
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-[9.5px] uppercase tracking-wider font-bold text-[var(--color-text-muted)]">
                  Role
                </span>
                <span className="font-semibold text-[11px] text-[#001840] mt-0.5">
                  {user.roleId}
                </span>
              </div>
              <DimensionalIcon name="shield" variant="gold" size="sm" />
            </div>

            <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border-subtle)]">
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-[9.5px] uppercase tracking-wider font-bold text-[var(--color-text-muted)]">
                  {authorizedUnitNames.length > 1 ? 'Active & Authorized Units' : 'Assigned Unit'}
                </span>
                <span className="font-semibold text-[11px] text-[#001840] mt-0.5 break-words">
                  {assignedUnitSummary || (isAdmin ? 'All Units (Admin)' : 'No unit assigned')}
                </span>
                {authorizedUnitNames.length > 1 && (
                  <span className="text-[10px] text-[var(--color-text-muted)] mt-0.5 break-words">
                    {authorizedUnitNames.join(', ')}
                  </span>
                )}
              </div>
              <DimensionalIcon name="database" variant="cream" size="sm" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Traceability Activity */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h3 className="text-sm sm:text-base font-bold tracking-tight text-[#001840] flex items-center gap-1.5">
            <History className="h-4 w-4 text-[var(--color-accent-accessible)]" />
            <span>Recent Traceability Activity</span>
          </h3>
          <Button asChild variant="outline" size="sm">
            <Link href="/history">View Full History</Link>
          </Button>
        </div>

        <RecentRecordsClient />
      </section>
    </div>
  );
}
