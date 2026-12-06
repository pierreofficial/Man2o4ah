'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  ArrowRight,
  MessageSquare,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { formatPostDate, PAGE_SIZE } from '@/components/blog/my-posts';
import { AdminModerationControls, ReportButton } from '@/components/moderation';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { TextArea } from '@/components/ui/text-area';
import { TextLink } from '@/components/ui/text-link';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { ErrorCode, isApiError } from '@/lib/api/errors';
import type { Me, Paginated, Schemas } from '@/lib/api/types';
import { loginUrl } from '@/lib/routes';
import { codePointLength } from '@/lib/validation/blog';
import {
  COMMENT_BODY_MAX,
  commentSchema,
  type CommentFormInput,
  type CommentFormValues,
} from '@/lib/validation/comment';
import styles from './post-page.module.css';

type CommentItem = Schemas['CommentResponseDto'];

export type PostCommentsProps = {
  postId: string;
  initialCount: number;
  viewer: Me | null;
  viewerResolved: boolean;
};

function CommentEditForm({
  comment,
  onSaved,
  onCancel,
}: {
  comment: CommentItem;
  onSaved: (updated: CommentItem) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const inFlightRef = useRef(false);

  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<CommentFormInput, unknown, CommentFormValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: { body: comment.body },
  });

  const bodyValue = useWatch({ control, name: 'body' });
  const charCount = codePointLength(bodyValue ?? '');

  const onSubmit = async (values: CommentFormValues) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSaving(true);

    try {
      const updated = await apiFetch<CommentItem>(
        `/comments/${encodeURIComponent(comment._id)}`,
        {
          method: 'PATCH',
          json: { body: values.body } satisfies Schemas['UpdateCommentDto'],
        },
      );
      onSaved(updated);
    } catch (error) {
      if (
        isApiError(error) &&
        error.statusCode === 400 &&
        error.code === ErrorCode.ValidationFailed &&
        error.details.length > 0
      ) {
        const bodyDetail = error.details.find((d) => d.field === 'body');
        if (bodyDetail) {
          setError('body', { message: bodyDetail.message });
        } else {
          toast.error(error.details[0].message);
        }
      } else {
        toast.error(
          isApiError(error)
            ? error.message
            : 'Could not update comment. Please try again.',
        );
      }
    } finally {
      inFlightRef.current = false;
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      className={styles.editForm}
      onSubmit={(event) => {
        void handleSubmit(onSubmit)(event);
      }}
    >
      <TextArea
        label="Edit comment"
        rows={3}
        disabled={saving}
        error={errors.body?.message}
        {...register('body')}
      />
      <div className={styles.formFooter}>
        <p
          className={`${
            charCount > COMMENT_BODY_MAX ? styles.counterOver : styles.counter
          } type-caption`}
        >
          {charCount} / {COMMENT_BODY_MAX}
        </p>
        <div className={styles.formActions}>
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={saving}
          >
            Save
          </Button>
        </div>
      </div>
    </form>
  );
}

/**
 * Chronological paged comments island with add/edit/delete and FE-67 moderation (BLG-05, BLG-07).
 */
export function PostComments({
  postId,
  initialCount,
  viewer,
  viewerResolved,
}: PostCommentsProps) {
  const toast = useToast();
  const [items, setItems] = useState<CommentItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(initialCount);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingComment, setDeletingComment] = useState<CommentItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const commentNodeRefs = useRef(new Map<string, HTMLLIElement>());
  const editButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const focusCommentIdRef = useRef<string | null>(null);
  const focusEditIdRef = useRef<string | null>(null);
  const focusHeadingPendingRef = useRef(false);
  const inFlightCreateRef = useRef(false);
  const inFlightDeleteRef = useRef(false);

  const {
    register,
    handleSubmit,
    control,
    setError,
    reset,
    formState: { errors },
  } = useForm<CommentFormInput, unknown, CommentFormValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: { body: '' },
  });

  const bodyValue = useWatch({ control, name: 'body' });
  const charCount = codePointLength(bodyValue ?? '');

  const fetchComments = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setLoadError(null);

      try {
        const data = await apiFetch<Paginated<CommentItem>>(
          `/posts/${encodeURIComponent(postId)}/comments?page=${targetPage}&limit=${PAGE_SIZE}`,
        );
        setItems(data.items);
        setPage(data.page);
        setTotal(data.total);
        setTotalPages(Math.max(1, data.totalPages));
      } catch (error) {
        setLoadError(
          isApiError(error)
            ? error.message
            : 'We could not load comments. Please try again.',
        );
      } finally {
        setLoading(false);
      }
    },
    [postId],
  );

  useEffect(() => {
    let cancelled = false;
    apiFetch<Paginated<CommentItem>>(
      `/posts/${encodeURIComponent(postId)}/comments?page=1&limit=${PAGE_SIZE}`,
    )
      .then((data) => {
        if (cancelled) return;
        setItems(data.items);
        setPage(data.page);
        setTotal(data.total);
        setTotalPages(Math.max(1, data.totalPages));
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(
          isApiError(error)
            ? error.message
            : 'We could not load comments. Please try again.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [postId]);

  useEffect(() => {
    if (loading) return;
    if (focusCommentIdRef.current) {
      const target = commentNodeRefs.current.get(focusCommentIdRef.current);
      if (target) {
        target.focus();
        focusCommentIdRef.current = null;
      }
    }
    if (focusHeadingPendingRef.current) {
      focusHeadingPendingRef.current = false;
      headingRef.current?.focus();
    }
  }, [items, loading]);

  useEffect(() => {
    if (editingId === null && focusEditIdRef.current) {
      const idToFocus = focusEditIdRef.current;
      focusEditIdRef.current = null;
      editButtonRefs.current.get(idToFocus)?.focus();
    }
  }, [editingId]);

  const handleCreate = async (values: CommentFormValues) => {
    if (inFlightCreateRef.current) return;
    inFlightCreateRef.current = true;
    setCreating(true);

    try {
      const created = await apiFetch<CommentItem>(
        `/posts/${encodeURIComponent(postId)}/comments`,
        {
          method: 'POST',
          json: { body: values.body } satisfies Schemas['CreateCommentDto'],
        },
      );
      reset({ body: '' });
      const nextTotal = total + 1;
      const lastPage = Math.max(1, Math.ceil(nextTotal / PAGE_SIZE));
      focusCommentIdRef.current = created._id;
      await fetchComments(lastPage);
    } catch (error) {
      if (
        isApiError(error) &&
        error.statusCode === 400 &&
        error.code === ErrorCode.ValidationFailed &&
        error.details.length > 0
      ) {
        const bodyDetail = error.details.find((d) => d.field === 'body');
        if (bodyDetail) {
          setError('body', { message: bodyDetail.message });
        } else {
          toast.error(error.details[0].message);
        }
      } else {
        toast.error(
          isApiError(error)
            ? error.message
            : 'Could not post comment. Please try again.',
        );
      }
    } finally {
      inFlightCreateRef.current = false;
      setCreating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingComment || inFlightDeleteRef.current) return;
    inFlightDeleteRef.current = true;
    setDeleting(true);

    const targetId = deletingComment._id;
    const nextPage = items.length <= 1 && page > 1 ? page - 1 : page;

    try {
      await apiFetch<void>(`/comments/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
      });
      setDeletingComment(null);
      focusHeadingPendingRef.current = true;
      await fetchComments(nextPage);
    } catch (error) {
      setDeletingComment(null);
      toast.error(
        isApiError(error)
          ? error.message
          : 'Could not delete comment. Please try again.',
      );
    } finally {
      inFlightDeleteRef.current = false;
      setDeleting(false);
    }
  };

  return (
    <section
      aria-labelledby="comments-heading"
      className={styles.commentsSection}
    >
      <h2
        id="comments-heading"
        ref={headingRef}
        tabIndex={-1}
        className={`${styles.commentsHeading} type-section-title`}
      >
        Comments ({total})
      </h2>

      {loading && (
        <div
          aria-busy="true"
          aria-label="Loading comments"
          className={styles.skeletonList}
        >
          <div className={styles.skeletonCard}>
            <Skeleton width="32%" height={16} />
            <Skeleton lines={2} />
          </div>
          <div className={styles.skeletonCard}>
            <Skeleton width="28%" height={16} />
            <Skeleton lines={2} />
          </div>
        </div>
      )}

      {!loading && loadError && (
        <ErrorBanner
          message={loadError}
          onRetry={() => void fetchComments(page)}
        />
      )}

      {!loading && !loadError && items.length === 0 && (
        <EmptyState
          icon={MessageSquare}
          title="No comments yet"
          description="Be the first to share a comment on this post."
          headingLevel={3}
          tone="surface"
        />
      )}

      {!loading && !loadError && items.length > 0 && (
        <ul className={styles.commentList}>
          {items.map((comment) => {
            const isOwner = viewer !== null && viewer._id === comment.authorId;
            const isEditing = editingId === comment._id;

            return (
              <li
                key={comment._id}
                tabIndex={-1}
                ref={(node) => {
                  if (node) {
                    commentNodeRefs.current.set(comment._id, node);
                  } else {
                    commentNodeRefs.current.delete(comment._id);
                  }
                }}
                className={styles.commentCard}
              >
                <div className={styles.commentHeader}>
                  <TextLink
                    href={`/authors/${comment.authorId}`}
                    prefetch={false}
                  >
                    {comment.authorName ?? 'Traveler'}
                  </TextLink>
                  <time dateTime={comment.createdAt} className="type-caption">
                    {formatPostDate(comment.createdAt)}
                  </time>
                </div>

                {isEditing ? (
                  <CommentEditForm
                    comment={comment}
                    onSaved={(updated) => {
                      setItems((prev) =>
                        prev.map((item) =>
                          item._id === updated._id ? updated : item,
                        ),
                      );
                      focusEditIdRef.current = comment._id;
                      setEditingId(null);
                    }}
                    onCancel={() => {
                      focusEditIdRef.current = comment._id;
                      setEditingId(null);
                    }}
                  />
                ) : (
                  <p className={`${styles.commentBody} type-body`}>
                    {comment.body}
                  </p>
                )}

                {viewerResolved && !isEditing && (
                  <div className={styles.commentActions}>
                    {isOwner && (
                      <>
                        <Button
                          ref={(node) => {
                            if (node) {
                              editButtonRefs.current.set(comment._id, node);
                            } else {
                              editButtonRefs.current.delete(comment._id);
                            }
                          }}
                          type="button"
                          variant="secondary"
                          iconStart={Pencil}
                          onClick={() => setEditingId(comment._id)}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          iconStart={Trash2}
                          aria-disabled={deleting ? 'true' : undefined}
                          className={deleting ? styles.softDisabled : undefined}
                          onClick={() => {
                            if (deleting) return;
                            setDeletingComment(comment);
                          }}
                        >
                          Delete
                        </Button>
                      </>
                    )}
                    <ReportButton
                      viewer={viewer}
                      targetType="comment"
                      targetId={comment._id}
                      parentId={postId}
                    />
                    <AdminModerationControls
                      viewer={viewer}
                      targetType="comment"
                      targetId={comment._id}
                      parentId={postId}
                      hidden={comment.isHidden}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!loading && !loadError && totalPages > 1 && (
        <nav aria-label="Comments pagination" className={styles.paginationNav}>
          <Button
            type="button"
            variant="secondary"
            iconStart={ArrowLeft}
            disabled={page <= 1}
            onClick={() => void fetchComments(page - 1)}
          >
            Previous
          </Button>
          <p
            className={`${styles.paginationIndicator} type-body-sm num`}
            aria-current="page"
          >
            Page {page} of {totalPages}
          </p>
          <Button
            type="button"
            variant="secondary"
            iconEnd={ArrowRight}
            disabled={page >= totalPages}
            onClick={() => void fetchComments(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}

      {viewerResolved &&
        (viewer === null ? (
          <div>
            <Button
              variant="secondary"
              href={loginUrl(`/blog/${postId}`)}
              prefetch={false}
            >
              Log in to comment
            </Button>
          </div>
        ) : (
          <form
            noValidate
            className={styles.commentForm}
            onSubmit={(event) => {
              void handleSubmit(handleCreate)(event);
            }}
          >
            <TextArea
              label="Add a comment"
              rows={3}
              disabled={creating}
              placeholder="Write a comment…"
              error={errors.body?.message}
              {...register('body')}
            />
            <div className={styles.formFooter}>
              <p
                className={`${
                  charCount > COMMENT_BODY_MAX
                    ? styles.counterOver
                    : styles.counter
                } type-caption`}
              >
                {charCount} / {COMMENT_BODY_MAX}
              </p>
              <Button
                type="submit"
                variant="primary"
                loading={creating}
                disabled={creating}
              >
                Post comment
              </Button>
            </div>
          </form>
        ))}

      <ConfirmDialog
        open={deletingComment !== null}
        title="Delete comment?"
        message="This comment will be permanently removed. This cannot be undone."
        confirmLabel="Delete comment"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeletingComment(null);
        }}
      />
    </section>
  );
}
