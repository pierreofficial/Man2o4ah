import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, ErrorCode } from '@/lib/api/errors';
import type { Me } from '@/lib/api/types';

const toastMock = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
};

vi.mock('@/lib/api/client', () => ({ apiFetch: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({
  useToast: () => toastMock,
}));

import { apiFetch } from '@/lib/api/client';
import { PostLikeButton } from './post-like-button';

const POST_ID = '6736f0b2c5a1b2c3d4e5f610';
const VIEWER: Me = {
  _id: '6736f0b2c5a1b2c3d4e5f603',
  name: 'Sara',
  email: 'sara@example.com',
  role: 'user',
  status: 'active',
  preferredCurrency: 'USD',
  mustChangePassword: false,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('PostLikeButton', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset();
    toastMock.success.mockReset();
    toastMock.error.mockReset();
    toastMock.info.mockReset();
  });

  it('renders a link to /login with next parameter for guests', () => {
    render(<PostLikeButton postId={POST_ID} initialCount={4} viewer={null} />);

    const link = screen.getByRole('link', { name: 'Like post (4)' });
    expect(link).toHaveAttribute('href', `/login?next=%2Fblog%2F${POST_ID}`);
    expect(link).toHaveTextContent('(4)');
    expect(link.querySelector('[aria-live="polite"]')).toHaveTextContent('(4)');
  });

  it('toggles optimistically on like and unlike, reconciles server count, and prevents negative count', async () => {
    const user = userEvent.setup();
    vi.mocked(apiFetch)
      .mockResolvedValueOnce({ postId: POST_ID, likeCount: 5, liked: true })
      .mockResolvedValueOnce({ postId: POST_ID, likeCount: 0, liked: false });

    render(
      <PostLikeButton postId={POST_ID} initialCount={-3} viewer={VIEWER} />,
    );

    const btn = screen.getByRole('button', { name: 'Like post (0)' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(btn.querySelector('[aria-live="polite"]')).toHaveTextContent('(0)');

    await user.click(btn);
    expect(apiFetch).toHaveBeenCalledWith(`/posts/${POST_ID}/like`, {
      method: 'POST',
    });
    await waitFor(() => expect(btn).toHaveAttribute('aria-pressed', 'true'));
    expect(btn).toHaveTextContent('Liked (5)');

    await user.click(btn);
    expect(apiFetch).toHaveBeenLastCalledWith(`/posts/${POST_ID}/like`, {
      method: 'DELETE',
    });
    await waitFor(() => expect(btn).toHaveAttribute('aria-pressed', 'false'));
    expect(btn).toHaveTextContent('Like (0)');
  });

  it('keeps focus on button while pending with aria-disabled and sends 1 request on double-click', async () => {
    const user = userEvent.setup();
    const pending = deferred<{
      postId: string;
      likeCount: number;
      liked: boolean;
    }>();
    vi.mocked(apiFetch).mockReturnValueOnce(pending.promise);

    render(
      <PostLikeButton postId={POST_ID} initialCount={2} viewer={VIEWER} />,
    );

    const btn = screen.getByRole('button', { name: 'Like post (2)' });
    await user.dblClick(btn);

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(btn).toHaveTextContent('Liked (3)');
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    expect(btn).not.toHaveAttribute('disabled');
    expect(btn).toHaveFocus();

    pending.resolve({ postId: POST_ID, likeCount: 3, liked: true });
    await waitFor(() => expect(btn).not.toHaveAttribute('aria-disabled'));
    expect(btn).toHaveFocus();
  });

  it('rolls back optimistic update and shows error toast when request fails', async () => {
    const user = userEvent.setup();
    const pending = deferred<{
      postId: string;
      likeCount: number;
      liked: boolean;
    }>();
    vi.mocked(apiFetch).mockReturnValueOnce(pending.promise);

    render(
      <PostLikeButton postId={POST_ID} initialCount={7} viewer={VIEWER} />,
    );

    const btn = screen.getByRole('button', { name: 'Like post (7)' });
    await user.click(btn);

    // Optimistically incremented while request is pending
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(btn).toHaveTextContent('Liked (8)');

    pending.reject(
      new ApiError({
        statusCode: 500,
        code: ErrorCode.InternalError,
        message: 'Like service unavailable',
      }),
    );

    await waitFor(() => expect(btn).toHaveAttribute('aria-pressed', 'false'));
    expect(btn).toHaveTextContent('Like (7)');
    expect(toastMock.error).toHaveBeenCalledWith('Like service unavailable');
  });
});
