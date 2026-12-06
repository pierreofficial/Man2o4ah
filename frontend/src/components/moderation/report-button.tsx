'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Flag } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { TextArea } from '@/components/ui/text-area';
import { apiFetch } from '@/lib/api/client';
import { ErrorCode, isApiError } from '@/lib/api/errors';
import { loginUrl } from '@/lib/routes';
import { codePointLength } from '@/lib/validation/blog';
import {
  REPORT_REASON_MAX,
  reportSchema,
  type ReportFormInput,
  type ReportFormValues,
} from '@/lib/validation/moderation';
import {
  moderationTargetLabel,
  type ModerationTargetType,
  type ModerationViewer,
} from './moderation';
import styles from './moderation.module.css';

export type ReportButtonProps = {
  /** Signed-in viewer (`{ role }`) from the Server Component, or `null` for a guest. */
  viewer: ModerationViewer | null;
  /** Type of content being reported (`post`, `comment`, `review`, or `itinerary`). */
  targetType: ModerationTargetType;
  /** Mongo ObjectId of the reported content item. */
  targetId: string;
  /** Optional parent resource ID (for example `postId` for a comment or `hotelId` for a review). */
  parentId?: string;
  /** Optional content author ID provided by the host page when known. */
  authorId?: string;
  /** Optional initial reported state if supplied by the host content response. */
  initiallyReported?: boolean;
};

/**
 * Guest link to `/login?next=…` or signed-in trigger + modal dialog to submit a content report (GEN-09).
 */
export function ReportButton({
  viewer,
  targetType,
  targetId,
  parentId: _parentId,
  authorId: _authorId,
  initiallyReported = false,
}: ReportButtonProps) {
  void _parentId;
  void _authorId;

  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const [reported, setReported] = useState(initiallyReported);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const inFlightRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setError,
    reset,
    formState: { errors },
  } = useForm<ReportFormInput, unknown, ReportFormValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: { reason: '' },
  });

  const reasonValue = useWatch({ control, name: 'reason' });
  const charCount = codePointLength(reasonValue ?? '');
  const label = moderationTargetLabel(targetType);

  if (viewer === null) {
    const query = searchParams.toString();
    const currentPath = query ? `${pathname}?${query}` : pathname;
    return (
      <div className={styles.reportWrap}>
        <Button
          variant="secondary"
          iconStart={Flag}
          href={loginUrl(currentPath)}
          prefetch={false}
        >
          Report
        </Button>
      </div>
    );
  }

  const openDialog = () => {
    if (reported || submitting) return;
    setFormError(null);
    setOpen(true);
  };

  const closeDialog = () => {
    if (submitting) return;
    setFormError(null);
    setOpen(false);
  };

  const onSubmit = async (values: ReportFormValues) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSubmitting(true);
    setFormError(null);

    try {
      await apiFetch('/reports', {
        method: 'POST',
        json: {
          targetType,
          targetId,
          reason: values.reason,
        },
      });
      setReported(true);
      setAnnouncement(`Report submitted for this ${label}.`);
      setOpen(false);
      reset({ reason: '' });
    } catch (error) {
      if (
        isApiError(error) &&
        error.statusCode === 409 &&
        error.code === ErrorCode.AlreadyReported
      ) {
        setReported(true);
        setAnnouncement(`Report already submitted for this ${label}.`);
        setOpen(false);
        reset({ reason: '' });
      } else if (
        isApiError(error) &&
        error.statusCode === 400 &&
        error.code === ErrorCode.ValidationFailed &&
        error.details.length > 0
      ) {
        for (const detail of error.details) {
          if (detail.field === 'reason') {
            setError('reason', { message: detail.message });
          } else {
            setFormError(detail.message);
          }
        }
      } else if (isApiError(error)) {
        setFormError(error.message);
      } else {
        setFormError('Could not submit your report. Please try again.');
      }
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const { ref: reasonFieldRef, ...reasonRegistration } = register('reason');

  return (
    <div className={styles.reportWrap}>
      <Button
        variant="secondary"
        iconStart={Flag}
        aria-haspopup={reported ? undefined : 'dialog'}
        aria-label={reported ? `Reported ${label}` : `Report ${label}`}
        aria-disabled={reported ? 'true' : undefined}
        className={reported ? styles.softDisabled : undefined}
        onClick={openDialog}
      >
        {reported ? 'Reported' : 'Report'}
      </Button>

      <span role="status" aria-live="polite" className={styles.srOnly}>
        {announcement}
      </span>

      <Dialog
        open={open}
        onClose={closeDialog}
        title={`Report ${label}`}
        dismissible={!submitting}
        initialFocusRef={textareaRef}
      >
        <form
          noValidate
          onSubmit={(event) => {
            void handleSubmit(onSubmit)(event);
          }}
          className={styles.dialogForm}
        >
          <TextArea
            label="Reason"
            rows={4}
            disabled={submitting}
            placeholder={`Describe why you are reporting this ${label}…`}
            error={errors.reason?.message}
            {...reasonRegistration}
            ref={(node) => {
              reasonFieldRef(node);
              textareaRef.current = node;
            }}
          />

          <div className={styles.counterRow}>
            <p
              className={`${
                charCount > REPORT_REASON_MAX
                  ? styles.counterOver
                  : styles.counter
              } type-caption`}
            >
              {charCount} / {REPORT_REASON_MAX}
            </p>
          </div>

          {formError && (
            <p role="alert" className={`${styles.dialogAlert} type-body-sm`}>
              {formError}
            </p>
          )}

          <div className={styles.dialogFooter}>
            <Button
              variant="secondary"
              onClick={closeDialog}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={submitting}
            >
              Submit report
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
