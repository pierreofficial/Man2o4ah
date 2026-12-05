import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { ApiError, ErrorCode } from '@/lib/api/errors';
import type { Me, Role } from '@/lib/api/types';

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
let search = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => search,
}));
vi.mock('@/lib/api/client', () => ({ apiFetch: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ useToast: () => toast }));

import { apiFetch } from '@/lib/api/client';
import { RegisterForm } from './register-form';

const notLoggedIn = new ApiError({
  statusCode: 401,
  code: ErrorCode.SessionExpired,
  message: 'Your session has expired',
});

function me(role: Role, mustChangePassword = false): Me {
  return {
    _id: 'u1',
    name: 'Sara',
    email: 'sara@example.com',
    role,
    status: 'active',
    preferredCurrency: 'USD',
    mustChangePassword,
  };
}

/** `/auth/me` answers as a guest; `/auth/register` runs `registerCall`; anything else fails the test. */
function backend(registerCall: () => Promise<unknown>) {
  vi.mocked(apiFetch).mockImplementation((path: string) => {
    if (path === '/auth/me') return Promise.reject(notLoggedIn);
    if (path === '/auth/register') return registerCall();
    return Promise.reject(new Error(`unexpected call to ${path}`));
  });
}

function registerFails(error: ApiError) {
  backend(() => Promise.reject(error));
}

function renderForm(query = '') {
  search = new URLSearchParams(query);
  return render(<RegisterForm />);
}

const field = {
  name: () => screen.getByLabelText('Name'),
  email: () => screen.getByLabelText('Email'),
  password: () => screen.getByLabelText('Password'),
  terms: () =>
    screen.getByRole('checkbox', {
      name: 'I agree to the Terms and Privacy Policy',
    }),
  submit: () => screen.getByRole('button', { name: 'Create account' }),
};

async function fillAndSubmit({
  name = 'Sara Ali',
  email = 'sara@example.com',
  password = 'Journey2027',
  terms = true,
} = {}) {
  const u = userEvent.setup();
  if (name) await u.type(field.name(), name);
  if (email) await u.type(field.email(), email);
  if (password) await u.type(field.password(), password);
  if (terms) await u.click(field.terms());
  await u.click(field.submit());
  return u;
}

function ruleText(label: string) {
  return within(screen.getByRole('list'))
    .getByText(label, { exact: false })
    .closest('li')?.textContent;
}

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
  router.replace.mockReset();
  router.refresh.mockReset();
  router.push.mockReset();
  toast.success.mockReset();
  backend(() => Promise.resolve({ user: { ...me('user'), name: 'Sara Ali' } }));
});

describe('RegisterForm', () => {
  it('has labelled inputs with autocomplete hints and no axe violations', async () => {
    const { container } = renderForm();
    expect(field.name()).toHaveAttribute('autocomplete', 'name');
    expect(field.email()).toHaveAttribute('autocomplete', 'email');
    expect(field.email()).toHaveAttribute('type', 'email');
    expect(field.password()).toHaveAttribute('autocomplete', 'new-password');
    expect(field.password()).toHaveAttribute('type', 'password');
    expect(field.terms()).not.toBeChecked();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('describes the password with the live rules', () => {
    renderForm();
    expect(field.password()).toHaveAccessibleDescription(
      'At least 8 characters: not met No more than 72 characters: met At least one letter (A to Z): not met At least one digit (0 to 9): not met',
    );
  });

  it('updates each password rule as you type, including the 72-character maximum', async () => {
    renderForm();
    const u = userEvent.setup();
    expect(ruleText('At least one letter')).toMatch(/: not met$/);
    await u.type(field.password(), 'a');
    expect(ruleText('At least one letter')).toMatch(/: met$/);
    expect(ruleText('At least one digit')).toMatch(/: not met$/);
    expect(ruleText('At least 8 characters')).toMatch(/: not met$/);
    await u.type(field.password(), '1');
    expect(ruleText('At least one digit')).toMatch(/: met$/);
    await u.type(field.password(), 'bcdef');
    expect(ruleText('At least 8 characters')).toMatch(/: not met$/);
    await u.type(field.password(), 'g');
    expect(ruleText('At least 8 characters')).toMatch(/: met$/);
    expect(screen.getByRole('status')).toHaveTextContent(
      'At least 8 characters: met.',
    );

    // Paste up to exactly 72 characters, then one more.
    await u.clear(field.password());
    await u.click(field.password());
    await u.paste(`a1${'x'.repeat(70)}`);
    expect(ruleText('No more than 72 characters')).toMatch(/: met$/);
    await u.type(field.password(), 'x');
    expect(ruleText('No more than 72 characters')).toMatch(/: not met$/);
    await u.type(field.password(), '{Backspace}');
    expect(ruleText('No more than 72 characters')).toMatch(/: met$/);
  });

  it('registers without logging in, shows the toast and goes to login keeping a safe next', async () => {
    renderForm(`next=${encodeURIComponent('/flights/f1?cabin=economy')}`);
    await fillAndSubmit({ name: '  Sara Ali ', email: ' Sara@Example.com ' });
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(
        '/login?next=%2Fflights%2Ff1%3Fcabin%3Deconomy',
      ),
    );
    expect(apiFetch).toHaveBeenCalledWith('/auth/register', {
      method: 'POST',
      json: {
        name: 'Sara Ali',
        email: 'sara@example.com',
        password: 'Journey2027',
        acceptTerms: true,
      },
    });
    expect(toast.success).toHaveBeenCalledWith(
      'Account created, please log in',
    );
    // No login call and no session: only the guest check and the registration.
    expect(vi.mocked(apiFetch).mock.calls.map(([path]) => path)).toEqual([
      '/auth/me',
      '/auth/register',
    ]);
    expect(router.refresh).not.toHaveBeenCalled();
    // Disabled while the page navigates away.
    expect(field.submit()).toBeDisabled();
  });

  it.each([
    'https://evil.com',
    '//evil.com',
    '/\\evil.com',
    'javascript:alert(1)',
    '/register',
  ])('drops the unsafe next %s after registering', async (next) => {
    renderForm(`next=${encodeURIComponent(next)}`);
    await fillAndSubmit();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('requires the terms checkbox before calling the backend', async () => {
    renderForm();
    await fillAndSubmit({ terms: false });
    expect(field.terms()).toHaveAttribute('aria-invalid', 'true');
    expect(field.terms()).toHaveAccessibleDescription(
      'Agree to the Terms and Privacy Policy to create an account.',
    );
    expect(apiFetch).not.toHaveBeenCalledWith(
      '/auth/register',
      expect.anything(),
    );
  });

  it('toggles the checkbox from its label text and links the terms to /legal', async () => {
    renderForm();
    const u = userEvent.setup();
    await u.click(screen.getByText('I agree to the', { exact: false }));
    expect(field.terms()).toBeChecked();
    expect(
      screen.getByRole('link', { name: 'Terms and Privacy Policy' }),
    ).toHaveAttribute('href', '/legal');
  });

  it('checks every field before calling the backend', async () => {
    renderForm();
    const u = userEvent.setup();
    await u.click(field.submit());
    expect(field.name()).toHaveAccessibleDescription('Enter your name.');
    expect(field.name()).toHaveAttribute('aria-invalid', 'true');
    expect(field.email()).toHaveAccessibleDescription(
      'Enter your email address.',
    );
    expect(field.password()).toHaveAccessibleDescription(
      expect.stringContaining('Enter a password.'),
    );
    expect(field.name()).toHaveFocus();
    await u.type(field.name(), 'Sara');
    await u.type(field.email(), 'sara');
    await u.type(field.password(), 'abcdefgh');
    await u.click(field.submit());
    expect(field.email()).toHaveAccessibleDescription(
      'Enter a valid email address.',
    );
    expect(field.password()).toHaveAccessibleDescription(
      expect.stringContaining('Add at least one digit (0 to 9).'),
    );
    expect(apiFetch).not.toHaveBeenCalledWith(
      '/auth/register',
      expect.anything(),
    );
  });

  it('shows the duplicate email error under the email field and keeps the entered values', async () => {
    registerFails(
      new ApiError({
        statusCode: 409,
        code: ErrorCode.EmailTaken,
        message: 'This email is already registered',
        details: [
          { field: 'email', message: 'This email is already registered' },
        ],
      }),
    );
    renderForm();
    await fillAndSubmit();
    await waitFor(() =>
      expect(field.email()).toHaveAccessibleDescription(
        'This email is already registered.',
      ),
    );
    expect(field.email()).toHaveAttribute('aria-invalid', 'true');
    expect(field.email()).toHaveFocus();
    expect(field.name()).toHaveValue('Sara Ali');
    expect(field.email()).toHaveValue('sara@example.com');
    expect(field.terms()).toBeChecked();
    // The password is cleared, as on the login form.
    expect(field.password()).toHaveValue('');
    expect(
      screen.queryByText('Something went wrong. Please try again.'),
    ).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('puts backend validation errors under their fields', async () => {
    registerFails(
      new ApiError({
        statusCode: 400,
        code: ErrorCode.ValidationFailed,
        message: 'Validation failed',
        details: [
          {
            field: 'name',
            message: 'name must be shorter than or equal to 100 characters',
          },
          {
            field: 'password',
            message:
              'password must have 8 to 72 characters, including at least one letter and one digit',
          },
          { field: 'acceptTerms', message: 'acceptTerms must be true' },
        ],
      }),
    );
    renderForm();
    await fillAndSubmit();
    await waitFor(() =>
      expect(field.name()).toHaveAccessibleDescription(
        'name must be shorter than or equal to 100 characters',
      ),
    );
    expect(field.password()).toHaveAccessibleDescription(
      expect.stringContaining(
        'password must have 8 to 72 characters, including at least one letter and one digit',
      ),
    );
    expect(field.terms()).toHaveAccessibleDescription(
      'acceptTerms must be true',
    );
    expect(field.name()).toHaveFocus();
  });

  it.each([
    [
      'an unknown error',
      new ApiError({
        statusCode: 500,
        code: ErrorCode.InternalError,
        message: 'x',
      }),
      'Something went wrong. Please try again.',
    ],
    [
      'a network failure',
      ApiError.network(new Error('down')),
      'Could not reach the server. Check your connection and try again.',
    ],
  ])('shows %s in a form banner', async (_, error, message) => {
    registerFails(error);
    renderForm();
    await fillAndSubmit();
    const alert = await screen.findByText(message);
    expect(alert.closest('[role="alert"]')).not.toBeNull();
    expect(field.email()).toHaveValue('sara@example.com');
    expect(field.password()).toHaveFocus();
    expect(field.password()).toHaveAccessibleDescription(
      expect.stringContaining(message),
    );
  });

  it('disables submit while the request is pending', async () => {
    let fail: (e: unknown) => void = () => {};
    backend(
      () =>
        new Promise((_, reject) => {
          fail = reject;
        }),
    );
    renderForm();
    await fillAndSubmit();
    expect(field.submit()).toBeDisabled();
    expect(field.submit()).toHaveAttribute('aria-busy', 'true');
    // A second submit while pending sends nothing more.
    fireEvent.submit(field.submit().closest('form')!);
    expect(
      vi.mocked(apiFetch).mock.calls.filter(([p]) => p === '/auth/register'),
    ).toHaveLength(1);
    fail(
      new ApiError({
        statusCode: 500,
        code: ErrorCode.InternalError,
        message: 'x',
      }),
    );
    await waitFor(() => expect(field.submit()).toBeEnabled());
  });

  it('keeps a safe next in the log in link and drops an unsafe one', () => {
    const { unmount } = renderForm('next=%2Fblog%2Fp1');
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?next=%2Fblog%2Fp1',
    );
    unmount();
    renderForm('next=https%3A%2F%2Fevil.com');
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('sends an already logged-in user to their landing page, ignoring next', async () => {
    vi.mocked(apiFetch).mockImplementation((path: string) =>
      path === '/auth/me'
        ? Promise.resolve(me('hotel_moderator'))
        : Promise.reject(new Error(`unexpected call to ${path}`)),
    );
    renderForm('next=%2Fbookings');
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/moderator/hotel'),
    );
  });

  it('sends a logged-in user who must change the password to /change-password', async () => {
    vi.mocked(apiFetch).mockResolvedValue(me('user', true));
    renderForm();
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/change-password'),
    );
  });

  it.each([
    ['a guest (401)', notLoggedIn],
    ['an unreachable backend', ApiError.network(new Error('down'))],
  ])('keeps the form for %s', async (_, failure) => {
    vi.mocked(apiFetch).mockRejectedValue(failure);
    renderForm();
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/auth/me'));
    expect(router.replace).not.toHaveBeenCalled();
    expect(field.submit()).toBeEnabled();
  });
});
