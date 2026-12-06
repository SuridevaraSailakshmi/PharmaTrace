import { cookies } from 'next/headers';

export const ACTIVE_UNIT_COOKIE_NAME = 'pt_active_unit_id';

/**
 * Safely reads the active manufacturing unit ID cookie in Next.js server contexts.
 * Returns null when invoked outside a request scope (e.g. unit tests).
 */
export async function readActiveUnitCookie(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const val = cookieStore.get(ACTIVE_UNIT_COOKIE_NAME)?.value?.trim();
    return val || null;
  } catch {
    return null;
  }
}
