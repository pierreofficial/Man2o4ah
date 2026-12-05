import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { ApiError, ErrorCode } from '@/lib/api/errors';
import type { Role } from '@/lib/api/types';

let pathnameMock = '/blog/6736f0b2c5a1b2c3d4e5f610';
let searchParamsMock = new URLSearchParams('sort=top');

vi.mock('next/navigation', () => ({
  usePathname: () => pathnameMock,
  useSearchParams: () => searchParamsMock,
}));
vi.mock('@/lib/api/client', () => ({ apiFetch: vi.fn() }));

import { apiFetch } from '@/lib/api/client';
import type { ModerationTargetType } from './moderation';
import { ReportButton } from './report-button';

const TARGET_ID = '6736f0b2c5a1b2c3d4e5f610';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('ReportButton', () => {
  beforeEach(() => {
    pathnameMock = '/blog/6736f0b2c5a1b2c3d4e5f610';
    searchParamsMock = new URLSearchParams('sort=top');
    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue(undefined);
  });

  it('renders a link to /login with next parameter for guests and opens no dialog', async () => {
    const user = userEvent.setup();
    render(
      <ReportButton viewer={null} targetType="post" targetId={TARGET_ID} />,
    );

    const link = screen.getByRole('link', { name: 'Report' });
    expect(link).toHaveAttribute(
      'href',
      '/login?next=%2Fblog%2F6736f0b2c5a1b2c3d4e5f610%3Fsort%3Dtop',
    );
    await user.click(link);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each<Role>(['user', 'admin', 'airline_moderator', 'hotel_moderator'])(
    'opens accessible dialog and focuses textarea for signed-in role %s',
    async (role) => {
      const user = userEvent.setup();
      const { container } = render(
        <ReportButton
          viewer={{ role }}
          targetType="post"
          targetId={TARGET_ID}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Report post' }));
      expect(
        screen.getByRole('dialog', { name: 'Report post' }),
      ).toBeInTheDocument();
      expect(screen.getByLabelText('Reason')).toHaveFocus();
      expect(screen.getByText('0 / 500')).toBeInTheDocument();
      expect(await axe(container)).toHaveNoViolations();
    },
  );

  it('validates reason at 0, whitespace-only, 1, 500, and 501 characters including emoji code points', async () => {
    const user = userEvent.setup();
    render(
      <ReportButton
        viewer={{ role: 'user' }}
        targetType="comment"
        targetId={TARGET_ID}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Report comment' }));
    const textarea = screen.getByLabelText('Reason');
    const submitBtn = screen.getByRole('button', { name: 'Submit report' });

    // Empty submit
    await user.click(submitBtn);
    const emptyErr = await screen.findByText('Enter a reason for reporting.');
    expect(textarea).toHaveAttribute('aria-invalid', 'true');
    expect(textarea).toHaveAttribute(
      'aria-describedby',
      emptyErr.getAttribute('id')!,
    );
    expect(apiFetch).not.toHaveBeenCalled();

    // Whitespace-only submit
    await user.type(textarea, '   \n\t  ');
    await user.click(submitBtn);
    expect(
      await screen.findByText('Enter a reason for reporting.'),
    ).toBeInTheDocument();
    expect(apiFetch).not.toHaveBeenCalled();

    // 501 emojis (1002 UTF-16 units, 501 code points) -> invalid
    await user.clear(textarea);
    await user.click(textarea);
    await user.paste('😀'.repeat(501));
    expect(screen.getByText('501 / 500')).toBeInTheDocument();
    await user.click(submitBtn);
    const maxErr = await screen.findByText(
      'Reason must be 500 characters or fewer.',
    );
    expect(textarea).toHaveAttribute(
      'aria-describedby',
      maxErr.getAttribute('id')!,
    );
    expect(apiFetch).not.toHaveBeenCalled();

    // 500 emojis -> valid
    await user.clear(textarea);
    await user.click(textarea);
    await user.paste('😀'.repeat(500));
    expect(screen.getByText('500 / 500')).toBeInTheDocument();
    await user.click(submitBtn);
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(1));
    expect(apiFetch).toHaveBeenCalledWith('/reports', {
      method: 'POST',
      json: {
        targetType: 'comment',
        targetId: TARGET_ID,
        reason: '😀'.repeat(500),
      },
    });
  });

  it('accepts a 1-character reason and updates counter live', async () => {
    const user = userEvent.setup();
    render(
      <ReportButton
        viewer={{ role: 'user' }}
        targetType="review"
        targetId={TARGET_ID}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Report review' }));
    const textarea = screen.getByLabelText('Reason');
    await user.type(textarea, 'x');
    expect(screen.getByText('1 / 500')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Submit report' }));

    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(1));
    expect(apiFetch).toHaveBeenCalledWith('/reports', {
      method: 'POST',
      json: { targetType: 'review', targetId: TARGET_ID, reason: 'x' },
    });
  });

  it.each<ModerationTargetType>(['post', 'comment', 'review', 'itinerary'])(
    'submits once on double-click for %s and announces Reported state',
    async (targetType) => {
      const user = userEvent.setup();
      const pending = deferred<void>();
      vi.mocked(apiFetch).mockReturnValueOnce(pending.promise);

      render(
        <ReportButton
          viewer={{ role: 'user' }}
          targetType={targetType}
          targetId={TARGET_ID}
        />,
      );

      const trigger = screen.getByRole('button', {
        name: `Report ${targetType}`,
      });
      await user.click(trigger);

      const textarea = screen.getByLabelText('Reason');
      await user.type(textarea, '  Contains spam  ');
      const submitBtn = screen.getByRole('button', { name: 'Submit report' });
      await user.dblClick(submitBtn);

      expect(apiFetch).toHaveBeenCalledTimes(1);
      expect(apiFetch).toHaveBeenCalledWith('/reports', {
        method: 'POST',
        json: { targetType, targetId: TARGET_ID, reason: 'Contains spam' },
      });

      // Controls disabled and Escape/Cancel blocked while pending
      expect(textarea).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
      await user.keyboard('{Escape}');
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      pending.resolve();
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );

      const reportedBtn = screen.getByRole('button', {
        name: `Reported ${targetType}`,
      });
      expect(reportedBtn).toHaveFocus();
      expect(reportedBtn).toHaveTextContent('Reported');
      expect(reportedBtn).not.toHaveAttribute('disabled');
      expect(reportedBtn).toHaveAttribute('aria-disabled', 'true');
      expect(reportedBtn).not.toHaveAttribute('aria-haspopup');
      expect(screen.getByRole('status')).toHaveTextContent(
        `Report submitted for this ${targetType}.`,
      );

      // Re-activating the aria-disabled button does nothing
      await user.click(reportedBtn);
      await user.keyboard('{Enter}');
      await user.keyboard(' ');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(apiFetch).toHaveBeenCalledTimes(1);
    },
  );

  it('treats 409 ALREADY_REPORTED as Reported, restores focus, and passes axe', async () => {
    const user = userEvent.setup();
    vi.mocked(apiFetch).mockRejectedValueOnce(
      new ApiError({
        statusCode: 409,
        code: ErrorCode.AlreadyReported,
        message: 'You already reported this item',
      }),
    );

    const { container } = render(
      <ReportButton
        viewer={{ role: 'user' }}
        targetType="post"
        targetId={TARGET_ID}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Report post' }));
    await user.type(screen.getByLabelText('Reason'), 'Duplicate report');
    await user.click(screen.getByRole('button', { name: 'Submit report' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const reportedBtn = screen.getByRole('button', { name: 'Reported post' });
    expect(reportedBtn).toHaveFocus();
    expect(reportedBtn).toHaveTextContent('Reported');
    expect(reportedBtn).not.toHaveAttribute('disabled');
    expect(reportedBtn).toHaveAttribute('aria-disabled', 'true');
    expect(reportedBtn).not.toHaveAttribute('aria-haspopup');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('maps 400 VALIDATION_FAILED details to the reason field and keeps typed text', async () => {
    const user = userEvent.setup();
    vi.mocked(apiFetch).mockRejectedValueOnce(
      new ApiError({
        statusCode: 400,
        code: ErrorCode.ValidationFailed,
        message: 'Validation failed',
        details: [{ field: 'reason', message: 'Reason contains banned text' }],
      }),
    );

    render(
      <ReportButton
        viewer={{ role: 'user' }}
        targetType="post"
        targetId={TARGET_ID}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Report post' }));
    const textarea = screen.getByLabelText('Reason');
    await user.type(textarea, 'User typed reason');
    await user.click(screen.getByRole('button', { name: 'Submit report' }));

    expect(
      await screen.findByText('Reason contains banned text'),
    ).toBeInTheDocument();
    expect(textarea).toHaveValue('User typed reason');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it.each([404, 500])(
    'shows inline role="alert" for %s ApiError and keeps typed reason',
    async (statusCode) => {
      const user = userEvent.setup();
      vi.mocked(apiFetch).mockRejectedValueOnce(
        new ApiError({
          statusCode,
          code:
            statusCode === 404 ? ErrorCode.NotFound : ErrorCode.InternalError,
          message:
            statusCode === 404
              ? 'Content not found'
              : 'Unexpected server failure',
        }),
      );

      render(
        <ReportButton
          viewer={{ role: 'user' }}
          targetType="itinerary"
          targetId={TARGET_ID}
        />,
      );

      await user.click(
        screen.getByRole('button', { name: 'Report itinerary' }),
      );
      const textarea = screen.getByLabelText('Reason');
      await user.type(textarea, 'Preserved reason text');
      await user.click(screen.getByRole('button', { name: 'Submit report' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        statusCode === 404 ? 'Content not found' : 'Unexpected server failure',
      );
      expect(textarea).toHaveValue('Preserved reason text');
    },
  );

  it('closes without sending a request on Cancel and Escape', async () => {
    const user = userEvent.setup();
    render(
      <ReportButton
        viewer={{ role: 'user' }}
        targetType="post"
        targetId={TARGET_ID}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Report post' });
    await user.click(trigger);
    await user.type(screen.getByLabelText('Reason'), 'Draft reason');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(apiFetch).not.toHaveBeenCalled();

    await user.click(trigger);
    expect(screen.getByLabelText('Reason')).toHaveValue('Draft reason');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('proves jsdom refuses focus() on natively disabled buttons and keeps initiallyReported focusable', async () => {
    const nativeBtn = document.createElement('button');
    nativeBtn.disabled = true;
    document.body.appendChild(nativeBtn);
    nativeBtn.focus();
    expect(document.activeElement).toBe(document.body);
    nativeBtn.remove();

    const user = userEvent.setup();
    const { container } = render(
      <>
        <ReportButton
          viewer={{ role: 'user' }}
          targetType="post"
          targetId={TARGET_ID}
          initiallyReported
        />
        <button type="button">After report</button>
      </>,
    );

    const btn = screen.getByRole('button', { name: 'Reported post' });
    expect(btn).toHaveTextContent('Reported');
    expect(btn).not.toHaveAttribute('disabled');
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    expect(btn).not.toHaveAttribute('aria-haspopup');
    expect(await axe(container)).toHaveNoViolations();

    await user.tab();
    expect(btn).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    await user.click(btn);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(apiFetch).not.toHaveBeenCalled();

    await user.tab();
    expect(screen.getByRole('button', { name: 'After report' })).toHaveFocus();
  });
});
