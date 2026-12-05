import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';

// The static shell checks the session in the browser (as the login page does), including the
// client's refresh retry; for a guest both answer 401. The login page does the same after the redirect.
const GUEST_NETWORK_ERRORS = [
  { url: '/api/auth/me', status: 401 },
  { url: '/api/auth/refresh', status: 401 },
];

const PASSWORD = 'Journey2027';

/** A fresh address per run, so tests repeat and never touch the shared role accounts. */
function uniqueEmail() {
  return `register.${crypto.randomUUID()}@example.com`;
}

async function fillForm(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Name', { exact: true }).fill('Register Tester');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  // The native input sits under the drawn box (CheckboxRow), so tick it from the keyboard.
  const terms = termsCheckbox(page);
  await terms.press('Space');
  await expect(terms).toBeChecked();
}

function termsCheckbox(page: Page) {
  return page.getByRole('checkbox', {
    name: 'I agree to the Terms and Privacy Policy',
  });
}

async function submit(page: Page, expectedStatus: number) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/auth/register' &&
        response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Create account' }).click(),
  ]);
  expect(response.status()).toBe(expectedStatus);
}

async function expectNoSession(page: Page) {
  const names = (await page.context().cookies()).map((cookie) => cookie.name);
  expect(names).not.toContain('access_token');
  expect(names).not.toContain('refresh_token');
}

async function expectCanLogIn(request: APIRequestContext, email: string) {
  // A separate request context: logging in here does not touch the page's cookies.
  const response = await request.post('/api/auth/login', {
    data: { email, password: PASSWORD },
  });
  expect(response.status(), await response.text()).toBe(200);
}

test.describe('create account page (FE-12)', () => {
  test.use({
    expectedNetworkErrors: [GUEST_NETWORK_ERRORS, { scope: 'test' }],
  });

  test('a new user lands on login with next kept, sees the toast and is not logged in', async ({
    page,
    request,
  }) => {
    const next = '/flights?from=CAI&to=DXB';
    await page.goto(`/register?next=${encodeURIComponent(next)}`);
    const email = uniqueEmail();
    await fillForm(page, email);
    await submit(page, 201);
    const toast = page
      .getByRole('status', { name: 'Notifications' })
      .getByText('Account created, please log in');
    await expect(toast).toBeVisible();
    await page.waitForURL(
      (url) =>
        url.pathname === '/login' &&
        url.searchParams.get('next') === next &&
        [...url.searchParams.keys()].length === 1,
    );
    // The toast survives the client navigation (ToastProvider lives in the root layout).
    await expect(toast).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Log in' }),
    ).toBeVisible();
    await expectNoSession(page);
    await expectCanLogIn(request, email);
  });

  test('an unsafe next is not kept', async ({ page }) => {
    await page.goto(
      `/register?next=${encodeURIComponent('https://evil.com/x')}`,
    );
    await expect(page.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
    await fillForm(page, uniqueEmail());
    await submit(page, 201);
    await page.waitForURL(
      (url) => url.pathname === '/login' && url.search === '',
    );
    expect(new URL(page.url()).host).toBe('localhost:3000');
    await expectNoSession(page);
  });

  test('the password rules update as you type', async ({ page }) => {
    await page.goto('/register');
    const rules = page
      .getByRole('list')
      .filter({ hasText: 'At least 8 characters' });
    const password = page.getByLabel('Password', { exact: true });
    await expect(rules.getByRole('listitem')).toHaveText([
      'At least 8 characters: not met',
      'No more than 72 characters: met',
      'At least one letter (A to Z): not met',
      'At least one digit (0 to 9): not met',
    ]);
    await password.fill('journey');
    await expect(rules.getByRole('listitem')).toHaveText([
      'At least 8 characters: not met',
      'No more than 72 characters: met',
      'At least one letter (A to Z): met',
      'At least one digit (0 to 9): not met',
    ]);
    await password.fill(`a1${'x'.repeat(71)}`);
    await expect(rules.getByRole('listitem').nth(1)).toHaveText(
      'No more than 72 characters: not met',
    );
  });

  test('the consent label toggles the checkbox and links to the legal page', async ({
    page,
  }) => {
    await page.goto('/register');
    const label = page.locator('label', { hasText: 'I agree to the' });
    const box = await label.boundingBox();
    expect(box).not.toBeNull();
    // Click the words "I agree", right of the 18px box and before the link.
    await label.click({ position: { x: 40, y: box!.height / 2 } });
    await expect(termsCheckbox(page)).toBeChecked();
    await expect(
      page.getByRole('link', { name: 'Terms and Privacy Policy' }),
    ).toHaveAttribute('href', '/legal');
  });

  test.describe('rejected by the backend', () => {
    test.use({
      expectedNetworkErrors: [
        [
          ...GUEST_NETWORK_ERRORS,
          { url: '/api/auth/register', status: 409, required: true },
        ],
        { scope: 'test' },
      ],
    });

    test('a duplicate email shows the error under the email field', async ({
      page,
      request,
    }) => {
      const email = uniqueEmail();
      const existing = await request.post('/api/auth/register', {
        data: {
          name: 'Existing Tester',
          email,
          password: PASSWORD,
          acceptTerms: true,
        },
      });
      expect(existing.status(), await existing.text()).toBe(201);

      await page.goto('/register?next=%2Fbookings');
      // Different case: the backend lowercases, so it is still the same account.
      await fillForm(page, email.toUpperCase());
      await submit(page, 409);
      const emailField = page.getByLabel('Email', { exact: true });
      await expect(emailField).toHaveAttribute('aria-invalid', 'true');
      await expect(emailField).toHaveAccessibleDescription(
        'This email is already registered.',
      );
      await expect(emailField).toHaveValue(email.toUpperCase());
      await expect(page.getByLabel('Name', { exact: true })).toHaveValue(
        'Register Tester',
      );
      await expect(page).toHaveURL(/\/register\?next=%2Fbookings$/);
      await expectNoSession(page);
    });
  });
});

test.describe('create account page for a logged-in user', () => {
  test.use({ role: 'user' });

  test('is sent by the page to their landing page, ignoring next', async ({
    page,
  }) => {
    const me = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/auth/me',
    );
    await page.goto('/register?next=%2Fbookings');
    expect((await me).status()).toBe(200);
    await page.waitForURL((url) => url.pathname === '/' && url.search === '');
  });
});
