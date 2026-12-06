import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { ApiError, ErrorCode } from '@/lib/api/errors';
import type { Role } from '@/lib/api/types';

const router = { push: vi.fn(), refresh: vi.fn() };

vi.mock('next/navigation', () => ({
  useRouter: () => router,
}));
vi.mock('@/lib/api/client', () => ({ apiFetch: vi.fn() }));
vi.mock('@/lib/actions/moderation', () => ({
  revalidateModeratedContent: vi.fn(),
}));

import { revalidateModeratedContent } from '@/lib/actions/moderation';
import { apiFetch } from '@/lib/api/client';
import { AdminModerationControls } from './admin-moderation-controls';
import type { ModerationTargetType } from './moderation';

const TARGET_ID = '6736f0b2c5a1b2c3d4e5f610';
const AUTHOR_ID = '6736f0b2c5a1b2c3d4e5f699';
const PARENT_ID = '6736f0b2c5a1b2c3d4e5f655';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('AdminModerationControls', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue(undefined);
    vi.mocked(revalidateModeratedContent).mockReset();
    vi.mocked(revalidateModeratedContent).mockResolvedValue({ ok: true });
    router.push.mockReset();
    router.refresh.mockReset();
  });

  it.each<Role | null>([null, 'user', 'airline_moderator', 'hotel_moderator'])(
    'renders nothing for viewer %j',
    (role) => {
      const { container } = render(
        <AdminModerationControls
          viewer={role ? { role } : null}
          targetType="post"
          targetId={TARGET_ID}
        />,
      );
      expect(container).toBeEmptyDOMElement();
    },
  );

  it('renders accessible Hide and Delete buttons for admin', async () => {
    const { container } = render(
      <AdminModerationControls
        viewer={{ role: 'admin' }}
        targetType="comment"
        targetId={TARGET_ID}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Hide comment' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete comment' }),
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('marks Hide aria-disabled and displays Hidden when hidden prop is true while preserving tab order', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AdminModerationControls
        viewer={{ role: 'admin' }}
        targetType="post"
        targetId={TARGET_ID}
        hidden
      />,
    );

    const hideBtn = screen.getByRole('button', { name: 'Hide post' });
    const deleteBtn = screen.getByRole('button', { name: 'Delete post' });
    expect(hideBtn).toHaveTextContent('Hidden');
    expect(hideBtn).not.toHaveAttribute('disabled');
    expect(hideBtn).toHaveAttribute('aria-disabled', 'true');
    expect(deleteBtn).toBeEnabled();
    expect(await axe(container)).toHaveNoViolations();

    await user.tab();
    expect(hideBtn).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    await user.click(hideBtn);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(apiFetch).not.toHaveBeenCalled();

    await user.tab();
    expect(deleteBtn).toHaveFocus();
  });

  it('cancelling Hide or Delete confirmation sends no request', async () => {
    const user = userEvent.setup();
    render(
      <AdminModerationControls
        viewer={{ role: 'admin' }}
        targetType="post"
        targetId={TARGET_ID}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Hide post' }));
    expect(screen.getByRole('dialog', { name: 'Hide post?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(apiFetch).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete post' }));
    const deleteDialog = screen.getByRole('dialog', { name: 'Delete post?' });
    expect(deleteDialog).toHaveTextContent('permanently deleted');
    expect(deleteDialog).toHaveTextContent('open reports about it');
    expect(deleteDialog).toHaveTextContent('comments, likes, and images');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it.each<ModerationTargetType>(['post', 'comment', 'review', 'itinerary'])(
    'calls exact Hide and Delete endpoints for %s, sending 1 request on double-click',
    async (targetType) => {
      const user = userEvent.setup();
      const pendingHide = deferred<void>();
      vi.mocked(apiFetch).mockReturnValueOnce(pendingHide.promise);

      render(
        <AdminModerationControls
          viewer={{ role: 'admin' }}
          targetType={targetType}
          targetId={TARGET_ID}
          parentId={PARENT_ID}
          authorId={AUTHOR_ID}
        />,
      );

      await user.click(
        screen.getByRole('button', { name: `Hide ${targetType}` }),
      );
      await user.dblClick(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: `Hide ${targetType}`,
        }),
      );
      expect(apiFetch).toHaveBeenCalledTimes(1);
      expect(apiFetch).toHaveBeenLastCalledWith(
        `/admin/content/${targetType}/${TARGET_ID}/hide`,
        { method: 'PATCH' },
      );

      pendingHide.resolve();
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));

      const hideBtn = screen.getByRole('button', {
        name: `Hide ${targetType}`,
      });
      expect(hideBtn).toHaveFocus();
      expect(hideBtn).toHaveTextContent('Hidden');
      expect(hideBtn).not.toHaveAttribute('disabled');
      expect(hideBtn).toHaveAttribute('aria-disabled', 'true');

      // Already-hidden button ignores Enter, Space, and clicks without opening a dialog
      await user.keyboard('{Enter}');
      await user.keyboard(' ');
      await user.click(hideBtn);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(apiFetch).toHaveBeenCalledTimes(1);

      // Delete
      const pendingDelete = deferred<void>();
      vi.mocked(apiFetch).mockReturnValueOnce(pendingDelete.promise);
      await user.click(
        screen.getByRole('button', { name: `Delete ${targetType}` }),
      );
      await user.dblClick(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: `Delete ${targetType}`,
        }),
      );
      expect(screen.getByRole('dialog')).toBeVisible();
      expect(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: `Delete ${targetType}`,
        }),
      ).toHaveAttribute('aria-busy', 'true');
      expect(apiFetch).toHaveBeenCalledTimes(2);
      expect(apiFetch).toHaveBeenLastCalledWith(
        `/admin/content/${targetType}/${TARGET_ID}`,
        { method: 'DELETE' },
      );

      expect(revalidateModeratedContent).toHaveBeenCalledTimes(
        targetType === 'post' || targetType === 'itinerary' ? 1 : 0,
      );
      pendingDelete.resolve();
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(2));

      if (targetType === 'post' || targetType === 'itinerary') {
        expect(revalidateModeratedContent).toHaveBeenCalledTimes(2);
        expect(revalidateModeratedContent).toHaveBeenLastCalledWith({
          targetType,
          targetId: TARGET_ID,
          parentId: PARENT_ID,
          authorId: AUTHOR_ID,
        });
      } else {
        expect(revalidateModeratedContent).not.toHaveBeenCalled();
      }

      const deleteBtn = screen.getByRole('button', {
        name: `Delete ${targetType}`,
      });
      expect(deleteBtn).not.toHaveAttribute('disabled');
      expect(deleteBtn).toHaveAttribute('aria-disabled', 'true');
      expect(hideBtn).toHaveAttribute('aria-disabled', 'true');
      expect(deleteBtn).toHaveFocus();

      await user.keyboard('{Enter}');
      await user.keyboard(' ');
      await user.click(deleteBtn);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(apiFetch).toHaveBeenCalledTimes(2);
    },
  );

  it('navigates to redirectAfterDelete after Delete revalidation succeeds', async () => {
    const user = userEvent.setup();
    render(
      <AdminModerationControls
        viewer={{ role: 'admin' }}
        targetType="post"
        targetId={TARGET_ID}
        authorId={AUTHOR_ID}
        redirectAfterDelete="/blog"
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Delete post' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Delete post',
      }),
    );

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/blog'));
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('shows inline role="alert" on API errors and calls router.refresh on 404', async () => {
    const user = userEvent.setup();
    vi.mocked(apiFetch)
      .mockRejectedValueOnce(
        new ApiError({
          statusCode: 403,
          code: ErrorCode.ForbiddenRole,
          message: 'Admin role required',
        }),
      )
      .mockRejectedValueOnce(
        new ApiError({
          statusCode: 404,
          code: ErrorCode.NotFound,
          message: 'Content not found',
        }),
      );

    render(
      <AdminModerationControls
        viewer={{ role: 'admin' }}
        targetType="comment"
        targetId={TARGET_ID}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Hide comment' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Hide comment',
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Admin role required',
    );
    expect(router.refresh).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Hide comment' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Delete comment' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Delete comment',
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Content not found',
    );
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('reports returned or thrown revalidation failures and retries only the Server Action cleanly', async () => {
    const user = userEvent.setup();
    const pendingRetry = deferred<{ ok: true }>();
    vi.mocked(revalidateModeratedContent)
      .mockResolvedValueOnce({ ok: false, message: 'Revalidation failed' })
      .mockRejectedValueOnce(new Error('Network dropped'))
      .mockReturnValueOnce(pendingRetry.promise);

    const { container } = render(
      <AdminModerationControls
        viewer={{ role: 'admin' }}
        targetType="post"
        targetId={TARGET_ID}
        authorId={AUTHOR_ID}
        redirectAfterDelete="/blog"
      />,
    );

    const hideBtn = screen.getByRole('button', { name: 'Hide post' });
    const deleteBtn = screen.getByRole('button', { name: 'Delete post' });

    await user.click(deleteBtn);
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Delete post',
      }),
    );

    const warning = await screen.findByRole('alert');
    expect(warning).toHaveTextContent('Action completed');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(router.push).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
    expect(deleteBtn).toHaveFocus();
    expect(hideBtn).not.toHaveAttribute('disabled');
    expect(hideBtn).toHaveAttribute('aria-disabled', 'true');
    expect(deleteBtn).not.toHaveAttribute('disabled');
    expect(deleteBtn).toHaveAttribute('aria-disabled', 'true');
    expect(await axe(container)).toHaveNoViolations();

    // First retry rejects -> warning remains, no second DELETE; Tab reaches Retry refresh directly
    const retryBtn = screen.getByRole('button', {
      name: 'Retry refresh for post',
    });
    await user.tab();
    expect(retryBtn).toHaveFocus();
    await user.click(retryBtn);
    await waitFor(() =>
      expect(revalidateModeratedContent).toHaveBeenCalledTimes(2),
    );
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();

    // Second retry double-click sends 1 call, succeeds -> redirects
    await user.dblClick(retryBtn);
    expect(revalidateModeratedContent).toHaveBeenCalledTimes(3);
    expect(apiFetch).toHaveBeenCalledTimes(1);

    pendingRetry.resolve({ ok: true });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/blog'));
  });

  it('restores focus to Hidden button on Hide revalidation failure and allows Tab to Retry refresh', async () => {
    const user = userEvent.setup();
    vi.mocked(revalidateModeratedContent)
      .mockResolvedValueOnce({ ok: false, message: 'Revalidation failed' })
      .mockResolvedValueOnce({ ok: true });

    const { container } = render(
      <AdminModerationControls
        viewer={{ role: 'admin' }}
        targetType="itinerary"
        targetId={TARGET_ID}
        authorId={AUTHOR_ID}
      />,
    );

    const hideBtn = screen.getByRole('button', { name: 'Hide itinerary' });
    const deleteBtn = screen.getByRole('button', { name: 'Delete itinerary' });

    await user.click(hideBtn);
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Hide itinerary',
      }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Action completed',
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(hideBtn).toHaveFocus();
    expect(hideBtn).toHaveTextContent('Hidden');
    expect(hideBtn).not.toHaveAttribute('disabled');
    expect(hideBtn).toHaveAttribute('aria-disabled', 'true');
    expect(deleteBtn).not.toHaveAttribute('disabled');
    expect(deleteBtn).toHaveAttribute('aria-disabled', 'true');
    expect(await axe(container)).toHaveNoViolations();

    const retryBtn = screen.getByRole('button', {
      name: 'Retry refresh for itinerary',
    });
    await user.tab();
    expect(deleteBtn).toHaveFocus();
    await user.tab();
    expect(retryBtn).toHaveFocus();

    await user.click(retryBtn);
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
  });
});
