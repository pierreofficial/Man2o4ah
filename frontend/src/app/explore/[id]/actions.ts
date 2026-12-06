'use server';

import { getCurrentUser } from '@/lib/auth';
import type { Role } from '@/lib/api/types';

/**
 * The viewer role for the client islands on the ISR public itinerary page.
 * Reading cookies in this on-demand action keeps the page itself static
 * (frontend.md section 6); guests get null.
 */
export async function getViewerRole(): Promise<Role | null> {
  const me = await getCurrentUser();
  return me?.role ?? null;
}
