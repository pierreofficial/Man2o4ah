'use client';

import { Heart } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import type { Me, Schemas } from '@/lib/api/types';
import { loginUrl } from '@/lib/routes';
import styles from './post-page.module.css';

export type PostLikeButtonProps = {
  postId: string;
  initialCount: number;
  viewer: Me | null;
};

/**
 * Optimistic like toggle for a published post (BLG-06).
 * `PostDetailResponseDto` carries no `likedByMe` flag, so signed-in viewers start
 * unpressed and reconcile with the idempotent POST/DELETE like response.
 */
export function PostLikeButton({
  postId,
  initialCount,
  viewer,
}: PostLikeButtonProps) {
  const toast = useToast();
  const safeInitial = Math.max(0, initialCount);
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(safeInitial);
  const [pending, setPending] = useState(false);
  const confirmedRef = useRef({ liked: false, count: safeInitial });
  const inFlightRef = useRef(false);

  if (viewer === null) {
    return (
      <Button
        variant="secondary"
        iconStart={Heart}
        href={loginUrl(`/blog/${postId}`)}
        prefetch={false}
        aria-label={`Like post (${count})`}
      >
        Like{' '}
        <span aria-live="polite" className="num">
          ({count})
        </span>
      </Button>
    );
  }

  const handleToggle = async () => {
    if (inFlightRef.current || pending) return;
    inFlightRef.current = true;
    setPending(true);

    const previous = confirmedRef.current;
    const nextLiked = !previous.liked;
    const optimisticCount = Math.max(0, previous.count + (nextLiked ? 1 : -1));
    setLiked(nextLiked);
    setCount(optimisticCount);

    try {
      const response = await apiFetch<Schemas['PostLikeResponseDto']>(
        `/posts/${encodeURIComponent(postId)}/like`,
        { method: nextLiked ? 'POST' : 'DELETE' },
      );
      const serverCount = Math.max(0, response.likeCount);
      confirmedRef.current = { liked: response.liked, count: serverCount };
      setLiked(response.liked);
      setCount(serverCount);
    } catch (error) {
      setLiked(previous.liked);
      setCount(previous.count);
      toast.error(
        isApiError(error)
          ? error.message
          : 'Could not update your like. Please try again.',
      );
    } finally {
      inFlightRef.current = false;
      setPending(false);
    }
  };

  return (
    <Button
      type="button"
      variant={liked ? 'primary' : 'secondary'}
      iconStart={Heart}
      aria-pressed={liked}
      aria-disabled={pending ? 'true' : undefined}
      aria-label={`${liked ? 'Unlike' : 'Like'} post (${count})`}
      className={pending ? styles.softDisabled : undefined}
      onClick={() => void handleToggle()}
    >
      {liked ? 'Liked' : 'Like'}{' '}
      <span aria-live="polite" className="num">
        ({count})
      </span>
    </Button>
  );
}
