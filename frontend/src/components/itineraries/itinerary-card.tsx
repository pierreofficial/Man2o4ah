import type { CSSProperties } from 'react';
import { PhotoCard } from '@/components/ui/photo-card';
import { formatDayCount } from './public-itineraries';

export type ItineraryCardProps = {
  /** Itinerary id; the whole card links to its public page (P07). */
  id: string;
  title: string;
  /**
   * Author display name. `GET /api/itineraries/public/search` does not send one
   * yet (ticket 246): pass it only when the backend contract provides it, never
   * a fabricated placeholder. The detail endpoint already has `authorName`.
   */
  authorName?: string | null;
  /** Country display names, e.g. `['Egypt']`. */
  countries?: string[];
  dayCount: number;
  coverSrc?: string | null;
  coverAlt?: string;
  /** Load the cover eagerly (above the fold). */
  priority?: boolean;
  className?: string;
  style?: CSSProperties;
};

/**
 * Shared public itinerary card (FE-06, reused by Home and the author page later).
 * Composes `PhotoCard` so the whole-card link, focus ring and missing-photo fallback
 * stay in one implementation; the itinerary copy rides on the card caption.
 */
export function ItineraryCard({
  id,
  title,
  authorName,
  countries = [],
  dayCount,
  coverSrc,
  coverAlt,
  priority = false,
  className,
  style,
}: ItineraryCardProps) {
  const caption = [
    authorName ? `by ${authorName}` : null,
    ...countries,
    formatDayCount(dayCount),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <PhotoCard
      href={`/explore/${id}`}
      imageSrc={coverSrc}
      imageAlt={coverAlt ?? title}
      title={title}
      caption={caption || undefined}
      priority={priority}
      className={className}
      style={style}
    />
  );
}
