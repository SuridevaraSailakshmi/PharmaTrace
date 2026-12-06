import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { MasterDataService } from '@/services/master-data/master-data.service';
import { handleMasterDataApiError } from '@/lib/utils/api-error';

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const created = await MasterDataService.createWarehouseFormat(body);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleMasterDataApiError(error, '/admin/master-data/warehouse-formats POST');
  }
}
