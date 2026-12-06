import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { MasterDataService } from '@/services/master-data/master-data.service';
import { handleMasterDataApiError } from '@/lib/utils/api-error';

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const context = await MasterDataService.getOperatorContext();
    return NextResponse.json(context);
  } catch (error) {
    return handleMasterDataApiError(error, '/master-data/context GET');
  }
}
