import type { Page, PlaywrightWorkerArgs } from '@playwright/test';
import type { Schemas } from '../../src/lib/api/types';
import { landingFor } from '../../src/lib/routes';
import { authFile } from '../support/accounts';
import { expect, test } from '../support/fixtures';

const LANDING = landingFor('hotel_moderator');

/**
 * A fresh password per test run, built at runtime so no credential is written in the code. It meets
 * the backend rule (8 to 72 characters with at least one letter and one digit): a letter, the 32 hex
 * characters of a random UUID and a digit, 34 characters in all.
 */
function makePassword(): string {
  return `p${crypto.randomUUID().replaceAll('-', '')}7`;
}

// The login page checks the session in the browser (FE-11); for a guest both calls answer 401.
const GUEST_NETWORK_ERRORS = [
  { url: '/api/auth/me', status: 401 },
  { url: '/api/auth/refresh', status: 401 },
];

/**
 * A new hotel and a new moderator for it with a temporary password (ACC-13), created by the
 * shared admin through the API (not the page, so no browser console entries). Each test gets
 * its own, so the shared role accounts are never changed.
 */
async function createTemporaryModerator(
  playwright: PlaywrightWorkerArgs['playwright'],
) {
  const admin = await playwright.request.newContext({
    baseURL: 'http://localhost:3000',
    storageState: authFile('admin'),
  });
  try {
    const id = crypto.randomUUID();
    const hotelResponse = await admin.post('/api/hotels', {
      data: {
        name: `FE13 Hotel ${id.slice(0, 8)}`,
        address: '1 Corniche Street',
        cityId: 'cairo',
      },
    });
    expect(hotelResponse.status(), await hotelResponse.text()).toBe(201);
    const hotel =
      (await hotelResponse.json()) as Schemas['HotelProfileResponseDto'];
    const email = `fe13.${id}@example.com`;
    const temporaryPassword = makePassword();
    const moderatorResponse = await admin.post('/api/admin/moderators', {
      data: {
        name: 'FE13 Moderator',
        email,
        role: 'hotel_moderator',
        providerId: hotel._id,
        temporaryPassword,
      } satisfies Schemas['CreateModeratorDto'],
    });
    expect(moderatorResponse.status(), await moderatorResponse.text()).toBe(
      201,
    );
    return { email, temporaryPassword };
  } finally {
    await admin.dispose();
  }
}

/** Logs in through the page's own request context: the cookies land in the browser context. */
async function logInThroughApi(page: Page, email: string, password: string) {
  const response = await page.request.post('/api/auth/login', {
    data: { email, password },
  });
  expect(response.status(), await response.text()).toBe(200);
}

async function submit(page: Page, expectedStatus: number) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/auth/change-password' &&
        response.request().method() === 'PATCH',
    ),
    page.getByRole('button', { name: 'Set new password' }).click(),
  ]);
  expect(response.status()).toBe(expectedStatus);
}

async function expectOnChangePassword(page: Page) {
  await page.waitForURL((url) => url.pathname === '/change-password');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Set a new password' }),
  ).toBeVisible();
}

test.describe('set a new password page (FE-13)', () => {
  test.use({
    expectedNetworkErrors: [GUEST_NETWORK_ERRORS, { scope: 'test' }],
  });

  test('a moderator with a temporary password is forced here, and other pages redirect here', async ({
    page,
    playwright,
  }) => {
    const { email, temporaryPassword } =
      await createTemporaryModerator(playwright);

    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(temporaryPassword);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expectOnChangePassword(page);

    // No menu: only the form and log out.
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('link')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    await expect(
      page.getByText(
        'Your account has a temporary password. Set a new password to continue.',
      ),
    ).toBeVisible();
    await expect(
      page.getByLabel('Current password', { exact: true }),
    ).toHaveAttribute('autocomplete', 'current-password');
    await expect(
      page.getByLabel('New password', { exact: true }),
    ).toHaveAttribute('autocomplete', 'new-password');

    // The role landing, another page of the app, and an auth page all end here.
    for (const path of [
      LANDING,
      `${LANDING}/calendar`,
      '/no-access',
      '/login',
    ]) {
      await page.goto(path);
      await expectOnChangePassword(page);
    }
  });

  test.describe('a wrong current password', () => {
    test.use({
      expectedNetworkErrors: [
        [
          {
            url: '/api/auth/change-password',
            method: 'PATCH',
            status: 400,
            required: true,
          },
        ],
        { scope: 'test' },
      ],
    });

    test('shows the error under the current password field', async ({
      page,
      playwright,
    }) => {
      const { email, temporaryPassword } =
        await createTemporaryModerator(playwright);
      await logInThroughApi(page, email, temporaryPassword);
      await page.goto('/change-password');
      await expectOnChangePassword(page);

      const current = page.getByLabel('Current password', { exact: true });
      const next = page.getByLabel('New password', { exact: true });
      const newPassword = makePassword();
      // Any other password is wrong: a second random one.
      await current.fill(makePassword());
      // The rule hints follow the new password as it is typed: letters only first.
      await next.fill('x'.repeat(10));
      await expect(
        page.getByRole('listitem').filter({ hasText: 'At least one digit' }),
      ).toHaveText('At least one digit (0 to 9): not met');
      await next.fill(newPassword);
      await expect(
        page.getByRole('listitem').filter({ hasText: 'At least one digit' }),
      ).toHaveText('At least one digit (0 to 9): met');

      await submit(page, 400);
      await expect(current).toHaveAttribute('aria-invalid', 'true');
      await expect(current).toHaveAccessibleDescription(
        /Current password is incorrect/,
      );
      await expect(current).toHaveValue('');
      await expect(next).toHaveValue(newPassword);
      await expect(page).toHaveURL(/\/change-password$/);
    });
  });

  test('a successful change lands on the dashboard, and other pages stop redirecting here', async ({
    page,
    playwright,
  }) => {
    const { email, temporaryPassword } =
      await createTemporaryModerator(playwright);
    await logInThroughApi(page, email, temporaryPassword);
    await page.goto('/change-password');
    await expectOnChangePassword(page);

    await page
      .getByLabel('Current password', { exact: true })
      .fill(temporaryPassword);
    await page.getByLabel('New password', { exact: true }).fill(makePassword());
    await submit(page, 204);
    await page.waitForURL(
      (url) => url.pathname === LANDING && url.search === '',
    );
    await expect(
      page.getByRole('heading', { level: 1, name: 'Hotel dashboard' }),
    ).toBeVisible();

    // The new session has the flag cleared.
    const me = await page.request.get('/api/auth/me');
    expect(me.status()).toBe(200);
    expect(await me.json()).toMatchObject({
      email,
      role: 'hotel_moderator',
      mustChangePassword: false,
    });

    await page.goto(`${LANDING}/calendar`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Room calendar' }),
    ).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`${LANDING}/calendar`);

    // The login page now sends the logged-in moderator to the dashboard, not here.
    await page.goto('/login');
    await page.waitForURL(
      (url) => url.pathname === LANDING && url.search === '',
    );
  });

  test('a guest is sent to log in with this page as next', async ({ page }) => {
    await page.goto('/change-password');
    await page.waitForURL(
      (url) =>
        url.pathname === '/login' &&
        url.searchParams.get('next') === '/change-password',
    );
    await expect(
      page.getByRole('heading', { level: 1, name: 'Log in' }),
    ).toBeVisible();
  });
});
