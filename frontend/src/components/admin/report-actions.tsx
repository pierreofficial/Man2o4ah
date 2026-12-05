'use client';

import { CheckCircle2, EyeOff, RotateCw, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { revalidateModeratedContent } from '@/app/admin/reports/actions';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import {
  deleteDialogCopy,
  hasStaticPublicPage,
  reportTargetLabel,
  type ReportAction,
  type ReportTargetType,
} from './reports';
import styles from './reports.module.css';

export type ReportActionsProps = {
  reportId: string;
  targetType: ReportTargetType;
  targetId: string;
  authorId?: string;
};

const SUCCESS_MESSAGES: Record<ReportAction, string> = {
  dismiss: 'Report dismissed',
  hide: 'Content hidden',
  delete: 'Content deleted',
};

export function ReportActions({
  reportId,
  targetType,
  targetId,
  authorId,
}: ReportActionsProps) {
  const router = useRouter();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<ReportAction | null>(null);
  const [resolvedPendingRefresh, setResolvedPendingRefresh] = useState<
    'hide' | 'delete' | null
  >(null);
  const [retryingRefresh, setRetryingRefresh] = useState(false);
  const inFlightRef = useRef(false);

  const label = reportTargetLabel(targetType);
  const dialogCopy = deleteDialogCopy(targetType);
  const isBusy = pendingAction !== null || retryingRefresh;
  const actionsDisabled = isBusy || resolvedPendingRefresh !== null;

  const runRevalidation = async (): Promise<boolean> => {
    try {
      const result = await revalidateModeratedContent({
        targetType,
        targetId,
        authorId,
      });
      return result.ok;
    } catch {
      return false;
    }
  };

  const resolve = async (action: ReportAction) => {
    if (inFlightRef.current || resolvedPendingRefresh !== null) return;
    inFlightRef.current = true;
    setPendingAction(action);

    try {
      await apiFetch(`/admin/reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH',
        json: { action },
      });

      if (
        (action === 'hide' || action === 'delete') &&
        hasStaticPublicPage(targetType)
      ) {
        const revalidated = await runRevalidation();
        setConfirmOpen(false);
        if (!revalidated) {
          setResolvedPendingRefresh(action);
          return;
        }
      } else {
        setConfirmOpen(false);
      }

      toast.success(SUCCESS_MESSAGES[action]);
      router.refresh();
    } catch (error) {
      setConfirmOpen(false);
      if (isApiError(error)) {
        toast.error(error.message);
        if (error.statusCode === 404 || error.statusCode === 409) {
          router.refresh();
        }
      } else {
        toast.error('Could not update report. Please try again.');
      }
    } finally {
      inFlightRef.current = false;
      setPendingAction(null);
    }
  };

  const retryRefresh = async () => {
    if (inFlightRef.current || resolvedPendingRefresh === null) return;
    inFlightRef.current = true;
    setRetryingRefresh(true);

    try {
      const revalidated = await runRevalidation();
      if (revalidated) {
        const completedAction = resolvedPendingRefresh;
        setResolvedPendingRefresh(null);
        toast.success(SUCCESS_MESSAGES[completedAction]);
        router.refresh();
      }
    } finally {
      inFlightRef.current = false;
      setRetryingRefresh(false);
    }
  };

  return (
    <div className={styles.actionsArea}>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          iconStart={CheckCircle2}
          aria-label={`Dismiss ${label}`}
          loading={pendingAction === 'dismiss'}
          disabled={actionsDisabled}
          onClick={() => void resolve('dismiss')}
        >
          Dismiss
        </Button>
        <Button
          variant="secondary"
          iconStart={EyeOff}
          aria-label={`Hide ${label}`}
          loading={pendingAction === 'hide'}
          disabled={actionsDisabled}
          onClick={() => void resolve('hide')}
        >
          Hide
        </Button>
        <Button
          variant="danger"
          iconStart={Trash2}
          aria-label={`Delete ${label}`}
          loading={pendingAction === 'delete'}
          disabled={actionsDisabled}
          onClick={() => setConfirmOpen(true)}
        >
          Delete
        </Button>

        <ConfirmDialog
          open={confirmOpen}
          title={dialogCopy.title}
          message={dialogCopy.message}
          confirmLabel={dialogCopy.confirmLabel}
          destructive
          loading={pendingAction === 'delete'}
          onConfirm={() => void resolve('delete')}
          onCancel={() => {
            if (!isBusy) setConfirmOpen(false);
          }}
        />
      </div>

      {resolvedPendingRefresh !== null && (
        <div role="alert" className={styles.refreshWarning}>
          <p className={`${styles.refreshWarningText} type-body-sm`}>
            Report resolved, but the public page could not be refreshed and may
            still show this {label} until refreshed. Leaving this page clears
            this retry option.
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
    </div>
  );
}
