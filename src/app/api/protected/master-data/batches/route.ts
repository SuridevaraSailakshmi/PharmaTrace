import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { MasterDataService } from '@/services/master-data/master-data.service';
import { handleMasterDataApiError } from '@/lib/utils/api-error';

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('productId');
    const unitId = searchParams.get('unitId') || undefined;

    if (!productId) {
      return NextResponse.json({ error: 'productId is required' }, { status: 400 });
    }

    const batches = await MasterDataService.getBatchesForProduct(productId, unitId);
    return NextResponse.json({ data: batches });
  } catch (error) {
    return handleMasterDataApiError(error, '/master-data/batches GET');
  }
}
