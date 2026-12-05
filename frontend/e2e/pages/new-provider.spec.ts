import type { Schemas } from '../../src/lib/api/types';
import { expect, test } from '../support/fixtures';

test.describe('admin new provider page', () => {
  test.use({ role: 'admin' });

  test('redirects missing/invalid type to airline, switches forms discarding data, and creates an airline with a maximum-length unbroken name on double-click', async ({
    page,
  }) => {
    await page.goto('/admin/providers/new');
    await expect(page).toHaveURL('/admin/providers/new?type=airline');

    await page.goto('/admin/providers/new?type=invalid');
    await expect(page).toHaveURL('/admin/providers/new?type=airline');

    const typeNav = page.getByRole('navigation', { name: 'Provider type' });
    await expect(
      typeNav.getByRole('link', { name: 'Airline', exact: true }),
    ).toHaveAttribute('aria-current', 'page');

    // Type something, switch to Hotel, switch back -> discarded
    await page.getByLabel(/Airline name/).fill('Temp Airline');
    await typeNav.getByRole('link', { name: 'Hotel', exact: true }).click();
    await expect(page).toHaveURL('/admin/providers/new?type=hotel');
    await expect(
      typeNav.getByRole('link', { name: 'Hotel', exact: true }),
    ).toHaveAttribute('aria-current', 'page');

    await typeNav.getByRole('link', { name: 'Airline', exact: true }).click();
    await expect(page).toHaveURL('/admin/providers/new?type=airline');
    await expect(page.getByLabel(/Airline name/)).toHaveValue('');

    // Create airline with lowercase code -> uppercased, trimmed name, double-click sends 1 POST
    const suffix = crypto.randomUUID().slice(0, 5);
    const name = `${'W'.repeat(95)}${suffix}`;
    const code = `f${Math.floor(10 + Math.random() * 89)}`.toLowerCase();
    let postCalls = 0;
    let sentPayload: Record<string, unknown> | null = null;
    let createdId = '';

    await page.route('**/api/airlines', async (route) => {
      if (route.request().method() === 'POST') {
        postCalls += 1;
        sentPayload = route.request().postDataJSON() as Record<string, unknown>;
        await new Promise((r) => setTimeout(r, 150));
        const res = await route.fetch();
        const body = (await res.json()) as Schemas['AirlineResponseDto'];
        createdId = body._id;
        await route.fulfill({ response: res, json: body });
        return;
      }
      await route.continue();
    });

    await page.getByLabel(/Airline name/).fill(`  ${name}  `);
    const codeInput = page.getByLabel(/Airline code/);
    await codeInput.fill(code);
    await expect(codeInput).toHaveValue(code.toUpperCase());

    const submitBtn = page.getByRole('button', {
      name: 'Create airline',
      exact: true,
    });
    await submitBtn.dblclick();

    await expect(
      page.getByRole('heading', { name: `${name} created`, exact: true }),
    ).toBeVisible();
    expect(postCalls).toBe(1);
    expect(sentPayload).toEqual({
      name,
      code: code.toUpperCase(),
    });

    await expect(
      page.getByRole('link', { name: 'Add its moderator', exact: true }),
    ).toHaveAttribute(
      'href',
      `/admin/accounts/new-moderator?type=airline&providerId=${createdId}`,
    );
    await expect(
      page
        .locator('section')
        .getByRole('link', { name: 'Back to providers', exact: true }),
    ).toHaveAttribute('href', '/admin/providers');
  });

  test('creates a hotel with a maximum-length unbroken name without countryCode or starRating when not rated', async ({
    page,
  }) => {
    const suffix = crypto.randomUUID().slice(0, 6);
    const name = `${'W'.repeat(144)}${suffix}`;
    let sentPayload: Record<string, unknown> | null = null;
    let createdId = '';

    await page.route('**/api/hotels', async (route) => {
      if (route.request().method() === 'POST') {
        sentPayload = route.request().postDataJSON() as Record<string, unknown>;
        const res = await route.fetch();
        const body = (await res.json()) as Schemas['HotelProfileResponseDto'];
        createdId = body._id;
        await route.fulfill({ response: res, json: body });
        return;
      }
      await route.continue();
    });

    await page.goto('/admin/providers/new?type=hotel');
    await expect(
      page.getByLabel('City').locator('option', { hasText: 'Cairo (Egypt)' }),
    ).toHaveCount(1);

    await page.getByLabel(/Hotel name/).fill(`  ${name}  `);
    await page.getByLabel(/Address/).fill('  15 Zamalek St  ');
    await page.getByLabel('City').selectOption('cairo');

    await page
      .getByRole('button', { name: 'Create hotel', exact: true })
      .click();

    await expect(
      page.getByRole('heading', { name: `${name} created`, exact: true }),
    ).toBeVisible();
    expect(sentPayload).toEqual({
      name,
      address: '15 Zamalek St',
      cityId: 'cairo',
    });
    expect(sentPayload).not.toHaveProperty('countryCode');
    expect(sentPayload).not.toHaveProperty('starRating');

    await expect(
      page.getByRole('link', { name: 'Add its moderator', exact: true }),
    ).toHaveAttribute(
      'href',
      `/admin/accounts/new-moderator?type=hotel&providerId=${createdId}`,
    );
  });

  test('validates airline and hotel fields on the client', async ({ page }) => {
    await page.goto('/admin/providers/new?type=airline');

    // Empty airline submit
    await page
      .getByRole('button', { name: 'Create airline', exact: true })
      .click();
    await expect(page.getByText('Airline name is required.')).toBeVisible();
    await expect(
      page.getByText(
        'Airline code must be 2 or 3 letters or numbers (A–Z, 0–9).',
      ),
    ).toBeVisible();

    // 101-char name and invalid code lengths/chars
    await page.getByLabel(/Airline name/).fill('a'.repeat(101));
    await page.getByLabel(/Airline code/).fill('A');
    await page
      .getByRole('button', { name: 'Create airline', exact: true })
      .click();
    await expect(
      page.getByText('Airline name must be 100 characters or fewer.'),
    ).toBeVisible();
    await expect(
      page.getByText(
        'Airline code must be 2 or 3 letters or numbers (A–Z, 0–9).',
      ),
    ).toBeVisible();

    await page.getByLabel(/Airline code/).fill('ABCD');
    await page
      .getByRole('button', { name: 'Create airline', exact: true })
      .click();
    await expect(
      page.getByText(
        'Airline code must be 2 or 3 letters or numbers (A–Z, 0–9).',
      ),
    ).toBeVisible();

    await page.getByLabel(/Airline code/).fill('A!');
    await page
      .getByRole('button', { name: 'Create airline', exact: true })
      .click();
    await expect(
      page.getByText(
        'Airline code must be 2 or 3 letters or numbers (A–Z, 0–9).',
      ),
    ).toBeVisible();

    // Hotel client validation
    await page.goto('/admin/providers/new?type=hotel');
    await page.getByLabel(/Hotel name/).fill('Valid Hotel');
    await page.getByLabel(/Address/).fill('a'.repeat(301));
    await page
      .getByRole('button', { name: 'Create hotel', exact: true })
      .click();
    await expect(
      page.getByText('Address must be 300 characters or fewer.'),
    ).toBeVisible();
    await expect(page.getByText('Select a city.')).toBeVisible();
  });
});

test.describe('duplicate airline code (409) and retry', () => {
  test.use({
    role: 'admin',
    expectedNetworkErrors: [
      { url: '/api/airlines', method: 'POST', status: 409, required: true },
    ],
  });

  test('maps 409 conflict to code field keeping data and succeeds on retry', async ({
    page,
  }) => {
    let postCalls = 0;
    await page.route('**/api/airlines', async (route) => {
      if (route.request().method() === 'POST') {
        postCalls += 1;
        if (postCalls === 1) {
          await route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 409,
              code: 'CONFLICT',
              message: 'An airline with this code already exists',
            }),
          });
          return;
        }
      }
      await route.continue();
    });

    await page.goto('/admin/providers/new?type=airline');
    await page.getByLabel(/Airline name/).fill('Test Air');
    await page.getByLabel(/Airline code/).fill('CA');
    await page
      .getByRole('button', { name: 'Create airline', exact: true })
      .click();

    await expect(
      page.getByText('An airline with this code already exists'),
    ).toBeVisible();
    await expect(page.getByLabel(/Airline name/)).toHaveValue('Test Air');
    await expect(page.getByLabel(/Airline code/)).toHaveValue('CA');
    await expect(
      page.getByRole('heading', { name: 'Test Air created' }),
    ).toHaveCount(0);
    expect(postCalls).toBe(1);

    const freshCode = `K${crypto.randomUUID().slice(0, 2).toUpperCase()}`;
    await page.getByLabel(/Airline code/).fill(freshCode);
    await page
      .getByRole('button', { name: 'Create airline', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Test Air created' }),
    ).toBeVisible();
    expect(postCalls).toBe(2);
  });
});

test.describe('400 VALIDATION_FAILED field details', () => {
  test.use({
    role: 'admin',
    expectedNetworkErrors: [
      { url: '/api/airlines', method: 'POST', status: 400, required: true },
    ],
  });

  test('maps 400 VALIDATION_FAILED details to name field keeping data', async ({
    page,
  }) => {
    let postCalls = 0;
    await page.route('**/api/airlines', async (route) => {
      if (route.request().method() === 'POST') {
        postCalls += 1;
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 400,
            code: 'VALIDATION_FAILED',
            message: 'Validation failed',
            details: [{ field: 'name', message: 'Name rejected' }],
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/admin/providers/new?type=airline');
    await page.getByLabel(/Airline name/).fill('Test Air');
    await page.getByLabel(/Airline code/).fill('CA');
    await page
      .getByRole('button', { name: 'Create airline', exact: true })
      .click();

    await expect(page.getByText('Name rejected')).toBeVisible();
    await expect(page.getByLabel(/Airline name/)).toHaveValue('Test Air');
    await expect(page.getByLabel(/Airline code/)).toHaveValue('CA');
    await expect(
      page.getByRole('heading', { name: 'Test Air created' }),
    ).toHaveCount(0);
    expect(postCalls).toBe(1);
  });
});

test.describe('500 internal server error', () => {
  test.use({
    role: 'admin',
    expectedNetworkErrors: [
      { url: '/api/airlines', method: 'POST', status: 500, required: true },
    ],
  });

  test('shows inline error alert on 500 response keeping form data', async ({
    page,
  }) => {
    let postCalls = 0;
    await page.route('**/api/airlines', async (route) => {
      if (route.request().method() === 'POST') {
        postCalls += 1;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 500,
            code: 'INTERNAL_ERROR',
            message: 'Unexpected server failure',
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/admin/providers/new?type=airline');
    await page.getByLabel(/Airline name/).fill('Test Air');
    await page.getByLabel(/Airline code/).fill('CA');
    await page
      .getByRole('button', { name: 'Create airline', exact: true })
      .click();

    await expect(page.getByText('Unexpected server failure')).toBeVisible();
    await expect(page.getByLabel(/Airline name/)).toHaveValue('Test Air');
    await expect(page.getByLabel(/Airline code/)).toHaveValue('CA');
    await expect(
      page.getByRole('heading', { name: 'Test Air created' }),
    ).toHaveCount(0);
    expect(postCalls).toBe(1);
  });
});

test('guests are redirected to login with next param', async ({
  request,
  page,
}) => {
  const guest = await request.get('/admin/providers/new?type=hotel', {
    maxRedirects: 0,
  });
  expect(guest.status()).toBe(307);
  const login = new URL(guest.headers().location, guest.url());
  expect(login.pathname).toBe('/login');
  expect(login.searchParams.get('next')).toBe(
    '/admin/providers/new?type=hotel',
  );

  await page.goto('/');
});

for (const role of ['user', 'airline_moderator', 'hotel_moderator'] as const) {
  test.describe(`${role} cannot access new provider page`, () => {
    test.use({
      role,
      expectedNetworkErrors: [
        // /no-access returns HTTP 404 until FE-50 is merged onto develop.
        { url: '/no-access', method: 'GET', status: 404, required: true },
      ],
    });

    test(`redirects ${role} to /no-access`, async ({ page }) => {
      await page.goto('/admin/providers/new?type=airline');
      await expect(page).toHaveURL(/\/no-access$/);
      await expect(
        page.getByRole('heading', { name: 'New provider', exact: true }),
      ).toHaveCount(0);
    });
  });
}
