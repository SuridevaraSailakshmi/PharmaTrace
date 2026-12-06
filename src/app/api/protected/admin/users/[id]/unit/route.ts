import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { AdminUserService } from '@/services/admin/admin-user.service';
import { handleMasterDataApiError } from '@/lib/utils/api-error';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const authorizedUnitIds = await AdminUserService.getUserAuthorizedUnits(id);
    return NextResponse.json({ authorizedUnitIds });
  } catch (error) {
    return handleMasterDataApiError(error, '/admin/users/[id]/unit GET');
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const body = await request.json();

    const defaultUnitId = body.defaultUnitId ? String(body.defaultUnitId) : null;
    const canSwitchUnits = Boolean(body.canSwitchUnits);
    const authorizedUnitIds = Array.isArray(body.authorizedUnitIds)
      ? body.authorizedUnitIds.map((v: unknown) => String(v))
      : [];

    await AdminUserService.updateUserUnitAssignment(
      user.id,
      id,
      defaultUnitId,
      canSwitchUnits,
      authorizedUnitIds
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleMasterDataApiError(error, '/admin/users/[id]/unit PATCH');
  }
}
