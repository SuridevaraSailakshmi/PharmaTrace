import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { MasterDataService } from '@/services/master-data/master-data.service';
import { handleMasterDataApiError } from '@/lib/utils/api-error';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const body = await request.json();
    const updated = await MasterDataService.updateWarehouseFormat(id, body);
    return NextResponse.json(updated);
  } catch (error) {
    return handleMasterDataApiError(error, '/admin/master-data/warehouse-formats/[id] PATCH');
  }
}
