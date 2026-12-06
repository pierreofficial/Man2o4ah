'use client';

import { useEffect, useState } from 'react';
import { AdminModerationControls, ReportButton } from '@/components/moderation';
import { apiFetch } from '@/lib/api/client';
import type { Me } from '@/lib/api/types';
import { PostAuthorActions } from './post-author-actions';
import { PostComments } from './post-comments';
import { PostLikeButton } from './post-like-button';
import styles from './post-page.module.css';

export type PostInteractiveProps = {
  postId: string;
  authorId: string;
  postTitle: string;
  initialLikeCount: number;
  initialCommentCount: number;
  isHidden: boolean;
};

/**
 * Client root for `/blog/[id]` engagement & moderation islands.
 * Learns the signed-in viewer on mount via `/auth/me` so the host page stays ISR-cacheable.
 */
export function PostInteractive({
  postId,
  authorId,
  postTitle,
  initialLikeCount,
  initialCommentCount,
  isHidden,
}: PostInteractiveProps) {
  const [viewer, setViewer] = useState<Me | null>(null);
  const [viewerResolved, setViewerResolved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch<Me>('/auth/me')
      .then((me) => {
        if (!cancelled) {
          setViewer(me);
          setViewerResolved(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setViewer(null);
          setViewerResolved(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const isAuthor = viewer !== null && viewer._id === authorId;

  return (
    <div className={styles.interactiveWrap}>
      {viewerResolved && (
        <div className={styles.actionsBar}>
          <div className={styles.primaryActions}>
            <PostLikeButton
              postId={postId}
              initialCount={initialLikeCount}
              viewer={viewer}
            />
            <ReportButton
              viewer={viewer}
              targetType="post"
              targetId={postId}
              authorId={authorId}
            />
          </div>

          <div className={styles.secondaryActions}>
            {isAuthor && (
              <PostAuthorActions postId={postId} postTitle={postTitle} />
            )}
            <AdminModerationControls
              viewer={viewer}
              targetType="post"
              targetId={postId}
              authorId={authorId}
              hidden={isHidden}
              redirectAfterDelete="/blog"
            />
          </div>
        </div>
      )}

      <PostComments
        postId={postId}
        initialCount={initialCommentCount}
        viewer={viewer}
        viewerResolved={viewerResolved}
      />
    </div>
  );
}
