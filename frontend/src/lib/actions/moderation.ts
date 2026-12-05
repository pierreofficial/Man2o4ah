'use server';

import { revalidatePath } from 'next/cache';
import {
  hasStaticPublicPage,
  type ModerationTargetType,
} from '@/components/moderation/moderation';
import { requireRole } from '@/lib/auth';

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
const GENERIC_FAILURE_MESSAGE = 'Could not refresh the public page.';

export type RevalidateModerationResult =
  { ok: true } | { ok: false; message: string };

/**
 * Revalidates ISR-cached public pages after an admin hides or deletes content (`frontend.md` §6).
 * Ignores any client-supplied paths and computes paths strictly from validated 24-hex IDs.
 */
export async function revalidateModeratedContent({
  targetType,
  targetId,
  parentId,
  authorId,
}: {
  targetType: ModerationTargetType;
  targetId: string;
  parentId?: string;
  authorId?: string;
}): Promise<RevalidateModerationResult> {
  await requireRole('admin');

  if (!OBJECT_ID_RE.test(targetId)) {
    console.error('[moderation] Invalid targetId for revalidation');
    return { ok: false, message: GENERIC_FAILURE_MESSAGE };
  }
  if (authorId !== undefined && !OBJECT_ID_RE.test(authorId)) {
    console.error('[moderation] Invalid authorId for revalidation');
    return { ok: false, message: GENERIC_FAILURE_MESSAGE };
  }
  if (parentId !== undefined && !OBJECT_ID_RE.test(parentId)) {
    console.error('[moderation] Invalid parentId for revalidation');
    return { ok: false, message: GENERIC_FAILURE_MESSAGE };
  }

  if (!hasStaticPublicPage(targetType)) {
    return { ok: true };
  }

  try {
    if (targetType === 'post') {
      revalidatePath(`/blog/${targetId}`);
      if (authorId) {
        revalidatePath(`/authors/${authorId}`);
      }
      return { ok: true };
    }

    if (targetType === 'itinerary') {
      revalidatePath(`/explore/${targetId}`);
      if (authorId) {
        revalidatePath(`/authors/${authorId}`);
      }
      return { ok: true };
    }

    return { ok: true };
  } catch (error) {
    console.error('[moderation] Revalidation failed:', error);
    return { ok: false, message: GENERIC_FAILURE_MESSAGE };
  }
}
