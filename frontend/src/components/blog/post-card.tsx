import Link from 'next/link';
import { Heart, ImageOff, MessageSquare } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Icon } from '@/components/ui/icon';
import styles from './post-card.module.css';

export type PostCardProps = {
  /** Post id; the whole card links to `/blog/{id}` (P09). */
  id: string;
  title: string;
  authorName?: string | null;
  /** ISO date-time of publication. */
  publishedAt?: string | null;
  excerpt?: string;
  likeCount: number;
  commentCount: number;
  imageSrc?: string | null;
  imageAlt?: string;
  titleAs?: 'h2' | 'h3';
  className?: string;
  style?: CSSProperties;
};

const dateFormat = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatPostDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/**
 * Shared published-post card (DESIGN.md BlogPostCard): cover, title, author,
 * date, excerpt and engagement counts. The whole card is one link to P09, so
 * Home and the author page can reuse it without nested interactive elements.
 */
export function PostCard({
  id,
  title,
  authorName,
  publishedAt,
  excerpt,
  likeCount,
  commentCount,
  imageSrc,
  imageAlt,
  titleAs: Title = 'h3',
  className,
  style,
}: PostCardProps) {
  const shareId = useId();
  const titleId = `${shareId}-title`;
  const detailsId = `${shareId}-details`;

  return (
    <article
      className={[styles.card, className].filter(Boolean).join(' ')}
      style={style}
      aria-labelledby={titleId}
    >
      <Link
        href={`/blog/${id}`}
        prefetch={false}
        className={styles.link}
        aria-labelledby={titleId}
        aria-describedby={detailsId}
      />
      <div className={styles.media}>
        {imageSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageSrc}
            alt={imageAlt ?? ''}
            className={styles.image}
            loading="lazy"
          />
        ) : (
          <div
            className={styles.placeholder}
            data-testid="post-card-placeholder"
          >
            <Icon icon={ImageOff} size={32} />
          </div>
        )}
      </div>
      <div className={styles.body}>
        <Title id={titleId} className={`${styles.title} type-card-name`}>
          {title}
        </Title>
        <div id={detailsId} className={styles.details}>
          <div className={`${styles.meta} type-caption`}>
            <Avatar name={authorName ?? 'Voyara'} size={24} />
            <span>{authorName ?? 'Unknown author'}</span>
            {publishedAt ? (
              <>
                <span aria-hidden="true">·</span>
                <time dateTime={publishedAt}>
                  {formatPostDate(publishedAt)}
                </time>
              </>
            ) : null}
          </div>
          {excerpt ? (
            <p className={`${styles.excerpt} type-body-sm`}>{excerpt}</p>
          ) : null}
          <div className={`${styles.stats} type-caption`}>
            <span className={styles.stat}>
              <Icon icon={Heart} size={16} />
              <span className="num">{likeCount}</span>{' '}
              {likeCount === 1 ? 'like' : 'likes'}
            </span>
            <span className={styles.stat}>
              <Icon icon={MessageSquare} size={16} />
              <span className="num">{commentCount}</span>{' '}
              {commentCount === 1 ? 'comment' : 'comments'}
            </span>
          </div>
        </div>
        <span className={`${styles.readMore} type-body-sm`} aria-hidden="true">
          Read more →
        </span>
      </div>
    </article>
  );
}
