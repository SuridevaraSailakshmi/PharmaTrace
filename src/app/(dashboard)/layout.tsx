import { AuthorizationService } from '@/lib/auth/AuthorizationService';
import { AppShell, type AppShellUnitSwitcher } from '@/components/layout/AppShell';
import { MasterDataService } from '@/services/master-data/master-data.service';
import { readActiveUnitCookie } from '@/lib/master-data/active-unit-cookie';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user;
  try {
    user = await AuthorizationService.requireActiveUser();
  } catch {
    redirect('/login');
  }

  let unitSwitcher: AppShellUnitSwitcher | undefined;
  try {
    const access = await MasterDataService.getUserUnitAccess(user);
    if (access.authorizedUnitIds.length > 0) {
      const supabase = await createClient();
      const { data: unitRows } = await (supabase
        .from('units')
        .select('id, unit_name, unit_code')
        .in('id', access.authorizedUnitIds)
        .eq('is_active', true)
        .order('unit_name', { ascending: true }) as unknown as Promise<{
          data: Array<{ id: string; unit_name: string; unit_code: string }> | null;
        }>);

      const units = (unitRows || []).map((row) => ({
        id: row.id,
        unitName: row.unit_name,
        unitCode: row.unit_code,
      }));

      if (units.length > 0) {
        const cookieUnit = await readActiveUnitCookie();
        const validCookie =
          Boolean(cookieUnit) &&
          units.some((u) => u.id === cookieUnit) &&
          (user.roleId === 'ADMIN' || access.canSwitchUnits || access.defaultUnitId === cookieUnit);

        const activeUnitId = validCookie
          ? cookieUnit
          : access.defaultUnitId && units.some((u) => u.id === access.defaultUnitId)
          ? access.defaultUnitId
          : units[0]?.id ?? null;

        unitSwitcher = {
          activeUnitId,
          canSwitchUnits: user.roleId === 'ADMIN' || access.canSwitchUnits,
          units,
        };
      }
    }
  } catch {
    unitSwitcher = undefined;
  }

  return (
    <AppShell userRole={user.roleId} unitSwitcher={unitSwitcher}>
      {children}
    </AppShell>
  );
}
