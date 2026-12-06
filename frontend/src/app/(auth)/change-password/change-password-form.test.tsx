import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, ErrorCode } from '@/lib/api/errors';

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/api/client', () => ({ apiFetch: vi.fn() }));

import { apiFetch } from '@/lib/api/client';
import { ChangePasswordForm } from './change-password-form';

const EMAIL = 'mod@example.com';
// Test passwords are built in code, not written as literals; each meets the password rule.
const TEMPORARY = 'a'.repeat(9) + '1'.repeat(5);
const NEW_PASSWORD = 'b'.repeat(7) + '2'.repeat(4);
const WRONG_PASSWORD = 'c'.repeat(8) + '3';

const field = {
  current: () => screen.getByLabelText('Current password'),
  next: () => screen.getByLabelText('New password'),
  submit: () => screen.getByRole('button', { name: 'Set new password' }),
};

/** PATCH runs `change`, POST /auth/login runs `login`; anything else fails the test. */
function backend(
  change: () => Promise<unknown>,
  login: () => Promise<unknown> = () =>
    Promise.resolve({
      user: { role: 'hotel_moderator', mustChangePassword: false },
    }),
) {
  vi.mocked(apiFetch).mockImplementation((path: string) => {
    if (path === '/auth/change-password') return change();
    if (path === '/auth/login') return login();
    return Promise.reject(new Error(`unexpected call to ${path}`));
  });
}

async function fillAndSubmit(current = TEMPORARY, next = NEW_PASSWORD) {
  const user = userEvent.setup();
  render(<ChangePasswordForm email={EMAIL} forced />);
  await user.type(field.current(), current);
  await user.type(field.next(), next);
  await user.click(field.submit());
  return user;
}

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
  router.replace.mockReset();
  router.refresh.mockReset();
});

describe('ChangePasswordForm', () => {
  it('logs in again with the new password after the change, then goes to the landing page', async () => {
    backend(() => Promise.resolve(undefined));
    await fillAndSubmit();

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/moderator/hotel'),
    );
    expect(apiFetch).toHaveBeenNthCalledWith(1, '/auth/change-password', {
      method: 'PATCH',
      json: { currentPassword: TEMPORARY, newPassword: NEW_PASSWORD },
    });
    expect(apiFetch).toHaveBeenNthCalledWith(2, '/auth/login', {
      method: 'POST',
      json: { email: EMAIL, password: NEW_PASSWORD },
    });
    expect(apiFetch).toHaveBeenCalledTimes(2);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledTimes(1);
    // Nothing keeps the passwords once the form has been sent.
    expect(field.current()).toHaveValue('');
    expect(field.next()).toHaveValue('');
    expect(field.submit()).toHaveAttribute('aria-busy', 'true');
  });

  it('sends the user to log in with the expired reason when the new login fails, with no raw error', async () => {
    backend(
      () => Promise.resolve(undefined),
      () =>
        Promise.reject(
          new ApiError({
            statusCode: 0,
            code: ErrorCode.NetworkError,
            message: 'Failed to fetch',
          }),
        ),
    );
    await fillAndSubmit();

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/login?reason=expired'),
    );
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.refresh).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('puts a wrong current password under its field and does not log in', async () => {
    backend(() =>
      Promise.reject(
        new ApiError({
          statusCode: 400,
          code: ErrorCode.ValidationFailed,
          message: 'Current password is incorrect',
          details: [
            {
              field: 'currentPassword',
              message: 'Current password is incorrect',
            },
          ],
        }),
      ),
    );
    await fillAndSubmit(WRONG_PASSWORD);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Current password is incorrect',
    );
    expect(field.current()).toHaveAttribute('aria-invalid', 'true');
    expect(field.current()).toHaveValue('');
    expect(field.current()).toHaveFocus();
    expect(field.next()).toHaveValue(NEW_PASSWORD);
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('disables the button while the change is pending', async () => {
    let finish!: () => void;
    backend(() => new Promise<void>((resolve) => (finish = resolve)));
    const user = await fillAndSubmit();

    expect(field.submit()).toHaveAttribute('aria-busy', 'true');
    expect(field.submit()).toBeDisabled();
    await user.click(field.submit());
    expect(apiFetch).toHaveBeenCalledTimes(1);
    finish();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
  });
});
