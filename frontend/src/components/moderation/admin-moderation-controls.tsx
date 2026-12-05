'use client';

import { EyeOff, RotateCw, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { revalidateModeratedContent } from '@/lib/actions/moderation';
import { apiFetch } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import {
  deleteDialogCopy,
  hasStaticPublicPage,
  hideDialogCopy,
  moderationTargetLabel,
  type ModerationTargetType,
  type ModerationViewer,
} from './moderation';
import styles from './moderation.module.css';

export type AdminModerationControlsProps = {
  /** Signed-in viewer (`{ role }`) from the Server Component, or `null` for a guest. */
  viewer: ModerationViewer | null;
  /** Type of content being moderated (`post`, `comment`, `review`, or `itinerary`). */
  targetType: ModerationTargetType;
  /** Mongo ObjectId of the moderated content item. */
  targetId: string;
  /** Optional parent resource ID (for example `postId` for a comment or `hotelId` for a review). */
  parentId?: string;
  /** Optional content author ID used to revalidate `/authors/[id]` when applicable. */
  authorId?: string;
  /** Whether the content is already hidden (`isHidden`), disabling the Hide button. */
  hidden?: boolean;
  /** Optional route (for example `/blog` or `/explore`) navigated to after deleting a standalone page. */
  redirectAfterDelete?: string;
};

type ModerationAction = 'hide' | 'delete';

/**
 * Admin-only Hide and Delete controls embedded on reportable content pages (GEN-10).
 * Both actions use ConfirmDialog because Hide has no undo in the UI.
 */
export function AdminModerationControls({
  viewer,
  targetType,
  targetId,
  parentId,
  authorId,
  hidden = false,
  redirectAfterDelete,
}: AdminModerationControlsProps) {
  const router = useRouter();
  const [confirmAction, setConfirmAction] = useState<ModerationAction | null>(
    null,
  );
  const [pendingAction, setPendingAction] = useState<ModerationAction | null>(
    null,
  );
  const [isHidden, setIsHidden] = useState(hidden);
  const [deleted, setDeleted] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingRefreshAction, setPendingRefreshAction] =
    useState<ModerationAction | null>(null);
  const [retryingRefresh, setRetryingRefresh] = useState(false);
  const inFlightRef = useRef(false);

  if (viewer?.role !== 'admin') {
    return null;
  }

  const label = moderationTargetLabel(targetType);
  const isBusy = pendingAction !== null || retryingRefresh;
  const actionsLocked = isBusy || deleted || pendingRefreshAction !== null;
  const hideSoftDisabled = isHidden || actionsLocked;
  const deleteSoftDisabled = actionsLocked;

  const runRevalidation = async (): Promise<boolean> => {
    try {
      const result = await revalidateModeratedContent({
        targetType,
        targetId,
        parentId,
        authorId,
      });
      return result.ok;
    } catch {
      return false;
    }
  };

  const finishSuccess = (action: ModerationAction) => {
    if (action === 'hide') {
      setIsHidden(true);
      router.refresh();
      return;
    }

    if (redirectAfterDelete) {
      router.push(redirectAfterDelete);
      return;
    }
    router.refresh();
  };

  const executeAction = async (action: ModerationAction) => {
    if (inFlightRef.current || pendingRefreshAction !== null) return;
    inFlightRef.current = true;
    setPendingAction(action);
    setActionError(null);

    try {
      if (action === 'hide') {
        await apiFetch(
          `/admin/content/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}/hide`,
          { method: 'PATCH' },
        );
        setIsHidden(true);
      } else {
        await apiFetch(
          `/admin/content/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}`,
          { method: 'DELETE' },
        );
        setDeleted(true);
      }

      if (hasStaticPublicPage(targetType)) {
        const revalidated = await runRevalidation();
        setConfirmAction(null);
        if (!revalidated) {
          setPendingRefreshAction(action);
          return;
        }
      } else {
        setConfirmAction(null);
      }

      finishSuccess(action);
    } catch (error) {
      setConfirmAction(null);
      if (isApiError(error)) {
        setActionError(error.message);
        if (error.statusCode === 404) {
          router.refresh();
        }
      } else {
        setActionError(`Could not ${action} this ${label}. Please try again.`);
      }
    } finally {
      inFlightRef.current = false;
      setPendingAction(null);
    }
  };

  const retryRefresh = async () => {
    if (inFlightRef.current || pendingRefreshAction === null) return;
    inFlightRef.current = true;
    setRetryingRefresh(true);

    try {
      const revalidated = await runRevalidation();
      if (revalidated) {
        const completed = pendingRefreshAction;
        setPendingRefreshAction(null);
        finishSuccess(completed);
      }
    } finally {
      inFlightRef.current = false;
      setRetryingRefresh(false);
    }
  };

  const dialogCopy =
    confirmAction === 'delete'
      ? deleteDialogCopy(targetType)
      : hideDialogCopy(targetType);

  return (
    <div className={styles.adminControls}>
      <div className={styles.adminButtons}>
        <Button
          variant="secondary"
          iconStart={EyeOff}
          aria-label={`Hide ${label}`}
          aria-disabled={hideSoftDisabled ? 'true' : undefined}
          className={hideSoftDisabled ? styles.softDisabled : undefined}
          onClick={() => {
            if (hideSoftDisabled) return;
            setActionError(null);
            setConfirmAction('hide');
          }}
        >
          {isHidden ? 'Hidden' : 'Hide'}
        </Button>

        <Button
          variant="danger"
          iconStart={Trash2}
          aria-label={`Delete ${label}`}
          aria-disabled={deleteSoftDisabled ? 'true' : undefined}
          className={deleteSoftDisabled ? styles.softDisabled : undefined}
          onClick={() => {
            if (deleteSoftDisabled) return;
            setActionError(null);
            setConfirmAction('delete');
          }}
        >
          Delete
        </Button>
      </div>

      {actionError && (
        <p role="alert" className={`${styles.adminAlert} type-body-sm`}>
          {actionError}
        </p>
      )}

      {pendingRefreshAction !== null && (
        <div role="alert" className={styles.refreshWarning}>
          <p className={`${styles.refreshWarningText} type-body-sm`}>
            Action completed, but the public page could not be refreshed and may
            still show this {label} until refreshed.
          </p>
          <Button
            variant="secondary"
            iconStart={RotateCw}
            aria-label={`Retry refresh for ${label}`}
            loading={retryingRefresh}
            disabled={retryingRefresh}
            onClick={() => void retryRefresh()}
          >
            Retry refresh
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        title={dialogCopy.title}
        message={dialogCopy.message}
        confirmLabel={dialogCopy.confirmLabel}
        destructive={confirmAction === 'delete'}
        loading={pendingAction !== null}
        onConfirm={() => {
          if (confirmAction) {
            void executeAction(confirmAction);
          }
        }}
        onCancel={() => {
          if (!isBusy) setConfirmAction(null);
        }}
      />
    </div>
  );
}
