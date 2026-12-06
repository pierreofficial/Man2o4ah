import type { Role, Schemas } from '@/lib/api/types';

/** Content type enum from the generated CreateReportDto (`post` | `comment` | `review` | `itinerary`). */
export type ModerationTargetType = Schemas['CreateReportDto']['targetType'];

/** Minimal viewer identity passed from a Server Component (`{ role }` or `null` for guests). */
export type ModerationViewer = {
  role: Role;
};

/**
 * Only posts (`/blog/[id]`, `/authors/[id]`) and public itineraries (`/explore/[id]`, `/authors/[id]`)
 * use ISR per `frontend.md` §6. Comments are client islands and hotel pages (`/hotels/[id]`) are dynamic SSR.
 */
export function hasStaticPublicPage(targetType: ModerationTargetType): boolean {
  return targetType === 'post' || targetType === 'itinerary';
}

export function moderationTargetLabel(
  targetType: ModerationTargetType,
): string {
  switch (targetType) {
    case 'post':
      return 'post';
    case 'comment':
      return 'comment';
    case 'review':
      return 'review';
    case 'itinerary':
      return 'itinerary';
  }
}

export function hideDialogCopy(targetType: ModerationTargetType): {
  title: string;
  message: string;
  confirmLabel: string;
} {
  const label = moderationTargetLabel(targetType);
  return {
    title: `Hide ${label}?`,
    message: `This ${label} will be hidden from public view, and open reports about it will be closed.`,
    confirmLabel: `Hide ${label}`,
  };
}

export function deleteDialogCopy(targetType: ModerationTargetType): {
  title: string;
  message: string;
  confirmLabel: string;
} {
  const label = moderationTargetLabel(targetType);
  const extraPostNote =
    targetType === 'post'
      ? ' Its comments, likes, and images will also be removed.'
      : '';
  return {
    title: `Delete ${label}?`,
    message: `This ${label} will be permanently deleted, and open reports about it will be closed.${extraPostNote} This cannot be undone.`,
    confirmLabel: `Delete ${label}`,
  };
}
