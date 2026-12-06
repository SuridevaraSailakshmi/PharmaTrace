import { NextResponse } from 'next/server';
import { AuthorizationService } from '@/lib/auth/AuthorizationService';
import { MasterDataService } from '@/services/master-data/master-data.service';
import { createClient } from '@/lib/supabase/server';
import { ACTIVE_UNIT_COOKIE_NAME } from '@/lib/master-data/active-unit-cookie';
import { handleMasterDataApiError } from '@/lib/utils/api-error';

export async function POST(request: Request) {
  try {
    const user = await AuthorizationService.requireActiveUser();

    let body: { unitId?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const unitId = typeof body.unitId === 'string' ? body.unitId.trim() : '';
    if (!unitId) {
      return NextResponse.json({ error: 'unitId is required' }, { status: 400 });
    }

    const enforced = await MasterDataService.isMasterDataEnforced();
    if (!enforced) {
      return NextResponse.json({ activeUnitId: null, enforced: false });
    }

    const access = await MasterDataService.getUserUnitAccess(user);
    if (user.roleId !== 'ADMIN') {
      if (!access.authorizedUnitIds.includes(unitId)) {
        return NextResponse.json(
          { error: 'UNAUTHORIZED_UNIT: You are not authorized to access this manufacturing unit.' },
          { status: 403 }
        );
      }
      if (!access.canSwitchUnits && access.defaultUnitId !== unitId) {
        return NextResponse.json(
          { error: 'UNIT_SWITCH_DISABLED: Unit switching is not enabled for your account.' },
          { status: 403 }
        );
      }
    }

    const supabase = await createClient();
    const { data: unitRow, error: unitErr } = await supabase
      .from('units')
      .select('id, is_active')
      .eq('id', unitId)
      .maybeSingle();

    if (unitErr || !unitRow || !(unitRow as { id: string; is_active: boolean }).is_active) {
      return NextResponse.json(
        { error: 'Selected manufacturing unit does not exist or is inactive.' },
        { status: 400 }
      );
    }

    const response = NextResponse.json({ success: true, activeUnitId: unitId });
    response.cookies.set(ACTIVE_UNIT_COOKIE_NAME, unitId, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (error) {
    return handleMasterDataApiError(error, '/master-data/active-unit POST');
  }
}
