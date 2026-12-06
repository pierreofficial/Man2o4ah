'use server';

import { revalidatePath } from 'next/cache';
import {
  hasStaticPublicPage,
  type ReportTargetType,
} from '@/components/admin/reports';
import { requireRole } from '@/lib/auth';

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
const GENERIC_FAILURE_MESSAGE = 'Could not refresh the public page.';

export type RevalidateResult = { ok: true } | { ok: false; message: string };

/**
 * Revalidates ISR-cached public pages after hiding or deleting reported content (frontend.md §6).
 * Hotels (`/hotels/[id]`) are dynamic SSR, and comments/reviews have no static public page.
 */
export async function revalidateModeratedContent({
  targetType,
  targetId,
  authorId,
}: {
  targetType: ReportTargetType;
  targetId: string;
  authorId?: string;
}): Promise<RevalidateResult> {
  await requireRole('admin');
  if (!hasStaticPublicPage(targetType)) {
    return { ok: true };
  }
  if (!OBJECT_ID_RE.test(targetId)) {
    console.error('[admin/reports] revalidateModeratedContent invalid ID');
    return { ok: false, message: GENERIC_FAILURE_MESSAGE };
  }

  try {
    if (targetType === 'post') {
      revalidatePath(`/blog/${targetId}`);
      if (authorId && OBJECT_ID_RE.test(authorId)) {
        revalidatePath(`/authors/${authorId}`);
      }
      return { ok: true };
    }

    if (targetType === 'itinerary') {
      revalidatePath(`/explore/${targetId}`);
      if (authorId && OBJECT_ID_RE.test(authorId)) {
        revalidatePath(`/authors/${authorId}`);
      }
      return { ok: true };
    }

    return { ok: true };
  } catch (error) {
    console.error('[admin/reports] revalidateModeratedContent failed:', error);
    return { ok: false, message: GENERIC_FAILURE_MESSAGE };
  }
}
