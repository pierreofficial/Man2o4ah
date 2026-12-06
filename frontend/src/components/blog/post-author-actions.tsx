'use client';

import { Pencil, RotateCw, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { revalidateDeletedPost } from '@/app/blog/mine/actions';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import styles from './post-page.module.css';

export type PostAuthorActionsProps = {
  postId: string;
  postTitle: string;
};

/**
 * Author-only Edit link and Delete control on `/blog/[id]`.
 * Revalidates ISR paths via `revalidateDeletedPost` before redirecting to `/blog/mine`.
 */
export function PostAuthorActions({
  postId,
  postTitle,
}: PostAuthorActionsProps) {
  const router = useRouter();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [retryingRefresh, setRetryingRefresh] = useState(false);
  const inFlightRef = useRef(false);

  const deleteLocked = pending || deleted || refreshFailed || retryingRefresh;

  const runRevalidation = async (): Promise<boolean> => {
    try {
      await revalidateDeletedPost(postId);
      return true;
    } catch {
      return false;
    }
  };

  const handleConfirmDelete = async () => {
    if (inFlightRef.current || deleted) return;
    inFlightRef.current = true;
    setPending(true);

    try {
      await apiFetch<void>(`/posts/${encodeURIComponent(postId)}`, {
        method: 'DELETE',
      });
      setDeleted(true);
      const revalidated = await runRevalidation();
      setConfirmOpen(false);
      if (!revalidated) {
        setRefreshFailed(true);
        return;
      }
      router.push('/blog/mine');
    } catch (error) {
      setConfirmOpen(false);
      toast.error(
        isApiError(error)
          ? error.message
          : 'Could not delete post. Please try again.',
      );
    } finally {
      inFlightRef.current = false;
      setPending(false);
    }
  };

  const handleRetryRefresh = async () => {
    if (inFlightRef.current || !refreshFailed) return;
    inFlightRef.current = true;
    setRetryingRefresh(true);

    try {
      const revalidated = await runRevalidation();
      if (revalidated) {
        setRefreshFailed(false);
        router.push('/blog/mine');
      }
    } finally {
      inFlightRef.current = false;
      setRetryingRefresh(false);
    }
  };

  return (
    <div className={styles.authorActions}>
      <div className={styles.authorButtons}>
        <Button
          variant="secondary"
          iconStart={Pencil}
          href={`/blog/${postId}/edit`}
          prefetch={false}
        >
          Edit
        </Button>
        <Button
          type="button"
          variant="danger"
          iconStart={Trash2}
          aria-disabled={deleteLocked ? 'true' : undefined}
          className={deleteLocked ? styles.softDisabled : undefined}
          onClick={() => {
            if (deleteLocked) return;
            setConfirmOpen(true);
          }}
        >
          Delete
        </Button>
      </div>

      {refreshFailed && (
        <div role="alert" className={styles.refreshWarning}>
          <p className={`${styles.refreshWarningText} type-body-sm`}>
            Post deleted, but this public page could not be refreshed and may
            remain visible for up to five minutes.
          </p>
          <div className={styles.refreshActions}>
            <Button
              type="button"
              variant="secondary"
              iconStart={RotateCw}
              loading={retryingRefresh}
              disabled={retryingRefresh}
              onClick={() => void handleRetryRefresh()}
            >
              Retry refresh
            </Button>
            <Button variant="secondary" href="/blog/mine">
              My posts
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Delete post?"
        message={
          <>
            &ldquo;{postTitle}&rdquo; and all of its comments, likes, and images
            will be permanently removed. This cannot be undone.
          </>
        }
        confirmLabel="Delete post"
        destructive
        loading={pending}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!pending) setConfirmOpen(false);
        }}
      />
    </div>
  );
}
