import type { Page } from '@playwright/test';
import type { Schemas } from '../../src/lib/api/types';
import { TestApi } from '../support/api';
import { expect, test } from '../support/fixtures';

async function gotoProviders(page: Page, url = '/admin/providers') {
  await page.goto(url);
  await expect(
    page.getByRole('form', { name: 'Filter providers' }),
  ).toHaveAttribute('data-hydrated', 'true');
}

test.describe('admin providers page', () => {
  test.use({ role: 'admin' });

  test('lists airlines and hotels, paginates, resets page on filter change, and links to create and add moderator', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000);
    const suffix = crypto.randomUUID().slice(0, 6);
    const airlineCode = `Q${Math.floor(1 + Math.random() * 8)}`;
    const airlineName = `FE43 Airline ${suffix}`;

    const airlineRes = await request.post('/api/airlines', {
      data: { name: airlineName, code: airlineCode },
    });
    expect(airlineRes.status(), await airlineRes.text()).toBe(201);
    const airline = (await airlineRes.json()) as Schemas['AirlineResponseDto'];

    const hotelPrefix = `FE43Hotel-${suffix}`;
    const createdHotels: Schemas['HotelProfileResponseDto'][] = [];
    for (let i = 1; i <= 11; i++) {
      const res = await request.post('/api/hotels', {
        data: {
          name: `${hotelPrefix}-${String(i).padStart(2, '0')}`,
          address: `${i} Nile Corniche`,
          cityId: 'cairo',
        },
      });
      expect(res.status(), await res.text()).toBe(201);
      createdHotels.push(
        (await res.json()) as Schemas['HotelProfileResponseDto'],
      );
    }

    // Verify header create links & both types listed
    await gotoProviders(page);
    await expect(
      page.getByRole('heading', { name: 'Providers', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'New airline', exact: true }),
    ).toHaveAttribute('href', '/admin/providers/new?type=airline');
    await expect(
      page.getByRole('link', { name: 'New hotel', exact: true }),
    ).toHaveAttribute('href', '/admin/providers/new?type=hotel');

    // Scrollable table region is keyboard focusable
    const tableRegion = page.getByRole('region', {
      name: 'Airlines and hotels',
    });
    await expect(tableRegion).toHaveAttribute('tabindex', '0');

    // Filter to our airline by type + status + q
    await page.getByLabel('Type').selectOption('airline');
    await expect(page).toHaveURL('/admin/providers?type=airline');
    await page.getByLabel('Status').selectOption('active');
    await expect(page).toHaveURL('/admin/providers?type=airline&status=active');
    await page.getByLabel('Search').fill(airlineName);
    await page.getByRole('button', { name: 'Search', exact: true }).click();

    await expect(page).toHaveURL(
      `/admin/providers?${new URLSearchParams({ type: 'airline', status: 'active', q: airlineName }).toString()}`,
    );
    const airlineRow = page.getByRole('row').filter({ hasText: airlineName });
    await expect(airlineRow).toContainText('Airline');
    await expect(airlineRow).toContainText(airlineCode);
    await expect(airlineRow).toContainText('Active');
    await expect(airlineRow).toContainText('0');
    await expect(
      airlineRow.getByRole('link', {
        name: `Add moderator for ${airlineName}`,
      }),
    ).toHaveAttribute(
      'href',
      `/admin/accounts/new-moderator?type=airline&providerId=${airline._id}`,
    );

    // Filtered empty state -> Clear filters link
    await page.getByLabel('Search').fill('NoSuchProviderXYZ999');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'No matching providers', exact: true }),
    ).toBeVisible();
    await page
      .getByRole('link', { name: 'Clear filters', exact: true })
      .click();
    await expect(page).toHaveURL('/admin/providers');

    // Filter to our 11 hotels -> pagination page 1 (10 rows), page 2 (1 row), out-of-range redirect
    await page.getByLabel('Type').selectOption('hotel');
    await expect(page).toHaveURL('/admin/providers?type=hotel');
    await page.getByLabel('Search').fill(hotelPrefix);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(
      `/admin/providers?type=hotel&q=${encodeURIComponent(hotelPrefix)}`,
    );

    const firstHotel = createdHotels[0]!;
    const hotelRow = page
      .getByRole('row')
      .filter({ hasText: hotelPrefix })
      .first();
    await expect(hotelRow).toContainText('Hotel');
    await expect(hotelRow).toContainText('Egypt');
    await expect(hotelRow).toContainText('Active');
    await expect(
      page.getByRole('row').filter({ hasText: hotelPrefix }),
    ).toHaveCount(10);

    await page
      .getByRole('navigation', { name: 'Pagination' })
      .getByRole('link', { name: 'Next' })
      .click();
    await expect(page).toHaveURL(
      `/admin/providers?type=hotel&q=${encodeURIComponent(hotelPrefix)}&page=2`,
    );
    await expect(
      page.getByRole('row').filter({ hasText: hotelPrefix }),
    ).toHaveCount(1);

    // Out-of-range page redirects to last valid page preserving filters
    await gotoProviders(
      page,
      `/admin/providers?type=hotel&q=${encodeURIComponent(hotelPrefix)}&page=99`,
    );
    await expect(page).toHaveURL(
      `/admin/providers?type=hotel&q=${encodeURIComponent(hotelPrefix)}&page=2`,
    );
    await expect(
      page
        .getByRole('link', {
          name: new RegExp(`Add moderator for ${hotelPrefix}`),
        })
        .first(),
    ).toHaveAttribute(
      'href',
      new RegExp(
        `^/admin/accounts/new-moderator\\?type=hotel&providerId=[a-f0-9]{24}$`,
      ),
    );

    // Changing filter from page 2 resets URL back to page 1
    await page.getByLabel('Status').selectOption('active');
    await expect(page).toHaveURL(
      `/admin/providers?type=hotel&status=active&q=${encodeURIComponent(hotelPrefix)}`,
    );
    await expect(
      page.getByRole('row').filter({ hasText: hotelPrefix }),
    ).toHaveCount(10);
    void firstHotel;
  });

  test('renders empty state cleanly for unmatched search', async ({ page }) => {
    const missing = `FE43Missing-${crypto.randomUUID().slice(0, 8)}`;
    await page.goto(`/admin/providers?q=${encodeURIComponent(missing)}`);

    await expect(
      page.getByRole('heading', { name: 'No matching providers', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Clear filters', exact: true }),
    ).toHaveAttribute('href', '/admin/providers');
    await expect(page.getByLabel('Search')).toHaveValue(missing);
  });

  test('supports individual filter selects, Enter submit, whitespace trimming, Clear, URL prefill, and browser history sync', async ({
    page,
    request,
  }) => {
    const suffix = crypto.randomUUID().slice(0, 6);
    const prefix = `FE43Filter-${suffix}`;
    const hotelName = `${prefix} Hotel`;
    const airlineName = `${prefix} Airline`;
    const airlineCode = `F${Math.floor(1 + Math.random() * 8)}`;

    const hotelRes = await request.post('/api/hotels', {
      data: {
        name: hotelName,
        address: '12 Zamalek St',
        cityId: 'cairo',
      },
    });
    expect(hotelRes.status(), await hotelRes.text()).toBe(201);

    const airlineRes = await request.post('/api/airlines', {
      data: { name: airlineName, code: airlineCode },
    });
    expect(airlineRes.status(), await airlineRes.text()).toBe(201);
    const airline = (await airlineRes.json()) as Schemas['AirlineResponseDto'];

    const deactivateRes = await request.patch(
      `/api/admin/providers/airline/${airline._id}/deactivate`,
    );
    expect(deactivateRes.status(), await deactivateRes.text()).toBe(204);

    await gotoProviders(page);
    const typeSelect = page.getByLabel('Type');
    const statusSelect = page.getByLabel('Status');
    const searchInput = page.getByLabel('Search');

    // Type select alone
    await typeSelect.selectOption('hotel');
    await expect(page).toHaveURL('/admin/providers?type=hotel');
    await expect(typeSelect).toHaveValue('hotel');
    await expect(statusSelect).toHaveValue('all');
    await expect(searchInput).toHaveValue('');

    // Clear resets controls and URL query string
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page).toHaveURL('/admin/providers');
    await expect(typeSelect).toHaveValue('all');
    await expect(statusSelect).toHaveValue('all');
    await expect(searchInput).toHaveValue('');

    // Status select alone + Enter submit with whitespace-padded Search
    await statusSelect.selectOption('inactive');
    await expect(page).toHaveURL('/admin/providers?status=inactive');

    await searchInput.fill(`   ${prefix}   `);
    await searchInput.press('Enter');
    await expect(page).toHaveURL(
      `/admin/providers?status=inactive&q=${encodeURIComponent(prefix)}`,
    );
    await expect(searchInput).toHaveValue(prefix);
    await expect(
      page.getByRole('row').filter({ hasText: airlineName }),
    ).toBeVisible();
    await expect(
      page.getByRole('row').filter({ hasText: hotelName }),
    ).toHaveCount(0);

    // Whitespace-only search omits q from URL and clears Search input
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page).toHaveURL('/admin/providers');
    await searchInput.fill('   \t  ');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL('/admin/providers');
    await expect(searchInput).toHaveValue('');

    // Combined submit -> Clear -> browser back/forward keeps fields synced
    await typeSelect.selectOption('hotel');
    await expect(page).toHaveURL('/admin/providers?type=hotel');
    await statusSelect.selectOption('active');
    await expect(page).toHaveURL('/admin/providers?type=hotel&status=active');
    await searchInput.fill(hotelName);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const hotelFilterUrl = `/admin/providers?${new URLSearchParams({ type: 'hotel', status: 'active', q: hotelName }).toString()}`;
    await expect(page).toHaveURL(hotelFilterUrl);

    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page).toHaveURL('/admin/providers');

    await page.goBack();
    await expect(page).toHaveURL(hotelFilterUrl);
    await expect(typeSelect).toHaveValue('hotel');
    await expect(statusSelect).toHaveValue('active');
    await expect(searchInput).toHaveValue(hotelName);

    await page.goForward();
    await expect(page).toHaveURL('/admin/providers');
    await expect(typeSelect).toHaveValue('all');
    await expect(statusSelect).toHaveValue('all');
    await expect(searchInput).toHaveValue('');

    // Direct URL load prefills Type, Status, and Search
    await gotoProviders(
      page,
      `/admin/providers?${new URLSearchParams({ type: 'airline', status: 'inactive', q: airlineName }).toString()}`,
    );
    await expect(typeSelect).toHaveValue('airline');
    await expect(statusSelect).toHaveValue('inactive');
    await expect(searchInput).toHaveValue(airlineName);
    await expect(
      page.getByRole('row').filter({ hasText: airlineName }),
    ).toContainText('Inactive');

    await typeSelect.selectOption('all');
    await expect(page).toHaveURL(
      `/admin/providers?${new URLSearchParams({ status: 'inactive', q: airlineName })}`,
    );
    await expect(searchInput).toHaveValue(airlineName);
    await statusSelect.selectOption('all');
    await expect(page).toHaveURL(
      `/admin/providers?${new URLSearchParams({ q: airlineName })}`,
    );
    await expect(searchInput).toHaveValue(airlineName);
  });

  test('validates q max length (100 allowed, >100 shows inline error tied with aria-describedby without navigating)', async ({
    page,
  }) => {
    await gotoProviders(page);

    let providerNavRequests = 0;
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (url.pathname === '/admin/providers' && url.search.includes('q=')) {
        providerNavRequests += 1;
      }
    });

    const searchInput = page.getByLabel('Search');
    await searchInput.fill('a'.repeat(101));
    await page.getByRole('button', { name: 'Search', exact: true }).click();

    const errorAlert = page.locator('p[role="alert"]', {
      hasText: 'Search must be 100 characters or fewer.',
    });
    await expect(errorAlert).toBeVisible();
    const errorId = await errorAlert.getAttribute('id');
    expect(errorId).toBeTruthy();
    await expect(searchInput).toHaveAttribute('aria-invalid', 'true');
    await expect(searchInput).toHaveAttribute('aria-describedby', errorId!);
    await expect(page).toHaveURL('/admin/providers');
    expect(providerNavRequests).toBe(0);

    // Clear resets validation error and input
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(errorAlert).toHaveCount(0);
    await expect(searchInput).toHaveValue('');

    // Exact 100 characters submits cleanly
    const exact100 = 'a'.repeat(100);
    await searchInput.fill(exact100);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(errorAlert).toHaveCount(0);
    await expect(page).toHaveURL(`/admin/providers?q=${exact100}`);
    expect(providerNavRequests).toBe(1);
  });

  test('deactivates on confirm (single PATCH on double-click) and reactivates without dialog', async ({
    page,
    request,
    playwright,
  }) => {
    const hotelName = `FE43 Toggle ${crypto.randomUUID().slice(0, 8)}`;
    const createRes = await request.post('/api/hotels', {
      data: {
        name: hotelName,
        address: '10 Tahrir Square',
        cityId: 'cairo',
      },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const hotel =
      (await createRes.json()) as Schemas['HotelProfileResponseDto'];

    const email = `fe43-${crypto.randomUUID()}@example.com`;
    const temporaryPassword = 'Temporary12345';
    const password = 'Moderator12345';
    const moderatorRes = await request.post('/api/admin/moderators', {
      data: {
        name: 'FE43 Search Moderator',
        email,
        role: 'hotel_moderator',
        providerId: hotel._id,
        temporaryPassword,
      },
    });
    expect(moderatorRes.status(), await moderatorRes.text()).toBe(201);

    const checkIn = new Date(Date.now() + 90 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const checkOut = new Date(Date.now() + 91 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const moderator = await playwright.request.newContext({
      baseURL: 'http://localhost:3000',
    });
    try {
      const login = await moderator.post('/api/auth/login', {
        data: { email, password: temporaryPassword },
      });
      expect(login.status(), await login.text()).toBe(200);
      const change = await moderator.patch('/api/auth/change-password', {
        data: { currentPassword: temporaryPassword, newPassword: password },
      });
      expect(change.status(), await change.text()).toBe(204);
      const relogin = await moderator.post('/api/auth/login', {
        data: { email, password },
      });
      expect(relogin.status(), await relogin.text()).toBe(200);
      const api = new TestApi(moderator);
      const room = await api.createRoom(hotel._id, {
        name: 'Searchable room',
        type: 'Double',
        beds: 1,
        maxOccupancy: 2,
        pricePerNightMinor: 19001,
      });
      await api.setAvailability(hotel._id, room._id, [
        { fromDate: checkIn, toDate: checkIn },
      ]);
    } finally {
      await moderator.dispose();
    }

    const searchUrl = `/api/hotels/search?${new URLSearchParams({
      cityId: 'cairo',
      checkIn,
      checkOut,
      guests: '1',
      rooms: '1',
      minPrice: '19001',
      maxPrice: '19001',
      limit: '50',
    })}`;
    const searchHotelIds = async () => {
      const res = await request.get(searchUrl);
      expect(res.status(), await res.text()).toBe(200);
      const result =
        (await res.json()) as Schemas['PaginatedHotelSearchResponseDto'];
      return result.items.map((item) => item._id);
    };
    expect(await searchHotelIds()).toContain(hotel._id);

    await page.goto(
      `/admin/providers?type=hotel&q=${encodeURIComponent(hotelName)}`,
    );
    const row = page.getByRole('row').filter({ hasText: hotelName });
    await expect(row).toContainText('Active');

    // Cancel deactivate keeps row active
    await row.getByRole('button', { name: `Deactivate ${hotelName}` }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(hotelName);
    await expect(dialog).toContainText('disappear from search');
    await expect(dialog).toContainText('existing bookings stay valid');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText('Active');
    expect(await searchHotelIds()).toContain(hotel._id);

    // Confirm deactivate sends exactly one PATCH even on double click
    let deactivateCalls = 0;
    await page.route(
      `**/api/admin/providers/hotel/${hotel._id}/deactivate`,
      async (route) => {
        if (route.request().method() === 'PATCH') {
          deactivateCalls += 1;
          await new Promise((r) => setTimeout(r, 150));
        }
        await route.continue();
      },
    );

    await row.getByRole('button', { name: `Deactivate ${hotelName}` }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Deactivate', exact: true })
      .dblclick();

    await expect(page.getByText(`${hotelName} deactivated`)).toBeVisible();
    await expect(row).toContainText('Inactive');
    expect(deactivateCalls).toBe(1);
    expect(await searchHotelIds()).not.toContain(hotel._id);

    // Reactivate needs no confirmation dialog
    await row.getByRole('button', { name: `Reactivate ${hotelName}` }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText(`${hotelName} reactivated`)).toBeVisible();
    await expect(row).toContainText('Active');
    expect(await searchHotelIds()).toContain(hotel._id);
  });
});

test.describe('admin providers page deactivate 500 error', () => {
  test.use({
    role: 'admin',
    expectedNetworkErrors: [
      {
        url: /^\/api\/admin\/providers\/hotel\/[a-f0-9]{24}\/deactivate$/,
        method: 'PATCH',
        status: 500,
        required: true,
      },
    ],
  });

  test('shows error toast and keeps row active on 500 response', async ({
    page,
    request,
  }) => {
    const hotelName = `FE43 Err500 ${crypto.randomUUID().slice(0, 8)}`;
    const createRes = await request.post('/api/hotels', {
      data: {
        name: hotelName,
        address: '10 Tahrir Square',
        cityId: 'cairo',
      },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const hotel =
      (await createRes.json()) as Schemas['HotelProfileResponseDto'];

    await page.route(
      `**/api/admin/providers/hotel/${hotel._id}/deactivate`,
      async (route) => {
        if (route.request().method() === 'PATCH') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 500,
              code: 'INTERNAL_ERROR',
              message: 'Could not update provider status',
            }),
          });
          return;
        }
        await route.continue();
      },
    );

    await page.goto(
      `/admin/providers?type=hotel&q=${encodeURIComponent(hotelName)}`,
    );
    await page.getByRole('button', { name: `Deactivate ${hotelName}` }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Deactivate', exact: true })
      .click();

    await expect(
      page.getByText('Could not update provider status'),
    ).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(
      page.getByRole('row').filter({ hasText: hotelName }),
    ).toContainText('Active');
  });
});

test.describe('admin providers page deactivate 409 conflict', () => {
  test.use({
    role: 'admin',
    expectedNetworkErrors: [
      {
        url: /^\/api\/admin\/providers\/hotel\/[a-f0-9]{24}\/deactivate$/,
        method: 'PATCH',
        status: 409,
        required: true,
      },
    ],
  });

  test('shows error toast and refreshes stale row on 409 conflict', async ({
    page,
    request,
  }) => {
    const hotelName = `FE43 Err409 ${crypto.randomUUID().slice(0, 8)}`;
    const createRes = await request.post('/api/hotels', {
      data: {
        name: hotelName,
        address: '20 Kasr El Nil',
        cityId: 'cairo',
      },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const hotel =
      (await createRes.json()) as Schemas['HotelProfileResponseDto'];

    await page.goto(
      `/admin/providers?type=hotel&q=${encodeURIComponent(hotelName)}`,
    );
    const row = page.getByRole('row').filter({ hasText: hotelName });
    await expect(row).toContainText('Active');

    // Update server state behind the open page so router.refresh() observes Inactive
    const deactivateRes = await request.patch(
      `/api/admin/providers/hotel/${hotel._id}/deactivate`,
    );
    expect(deactivateRes.status(), await deactivateRes.text()).toBe(204);

    await page.route(
      `**/api/admin/providers/hotel/${hotel._id}/deactivate`,
      async (route) => {
        if (route.request().method() === 'PATCH') {
          await route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 409,
              code: 'CONFLICT',
              message: 'Provider is already inactive',
            }),
          });
          return;
        }
        await route.continue();
      },
    );

    await row.getByRole('button', { name: `Deactivate ${hotelName}` }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Deactivate', exact: true })
      .click();

    await expect(page.getByText('Provider is already inactive')).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(row).toContainText('Inactive');
  });
});

test.describe('admin providers page deactivate 404 not found', () => {
  test.use({
    role: 'admin',
    expectedNetworkErrors: [
      {
        url: /^\/api\/admin\/providers\/hotel\/[a-f0-9]{24}\/deactivate$/,
        method: 'PATCH',
        status: 404,
        required: true,
      },
    ],
  });

  test('shows error toast and triggers router.refresh on 404 response', async ({
    page,
    request,
  }) => {
    const hotelName = `FE43 Err404 ${crypto.randomUUID().slice(0, 8)}`;
    const createRes = await request.post('/api/hotels', {
      data: {
        name: hotelName,
        address: '30 Corniche El Nil',
        cityId: 'cairo',
      },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const hotel =
      (await createRes.json()) as Schemas['HotelProfileResponseDto'];

    await page.route(
      `**/api/admin/providers/hotel/${hotel._id}/deactivate`,
      async (route) => {
        if (route.request().method() === 'PATCH') {
          await route.fulfill({
            status: 404,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 404,
              code: 'NOT_FOUND',
              message: 'Provider not found',
            }),
          });
          return;
        }
        await route.continue();
      },
    );

    await page.goto(
      `/admin/providers?type=hotel&q=${encodeURIComponent(hotelName)}`,
    );
    await page.getByRole('button', { name: `Deactivate ${hotelName}` }).click();

    const refreshPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/admin/providers') &&
        res.request().method() === 'GET' &&
        res.status() === 200,
    );
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Deactivate', exact: true })
      .click();

    await expect(page.getByText('Provider not found')).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
    await refreshPromise;
  });
});

test('guests are redirected to login with next param', async ({
  request,
  page,
}) => {
  const guest = await request.get('/admin/providers?type=hotel&page=2', {
    maxRedirects: 0,
  });
  expect(guest.status()).toBe(307);
  const login = new URL(guest.headers().location, guest.url());
  expect(login.pathname).toBe('/login');
  expect(login.searchParams.get('next')).toBe(
    '/admin/providers?type=hotel&page=2',
  );

  await page.goto('/');
});

for (const role of ['user', 'airline_moderator', 'hotel_moderator'] as const) {
  test.describe(`${role} cannot access providers page`, () => {
    test.use({
      role,
      expectedNetworkErrors: [
        { url: '/no-access', method: 'GET', status: 404, required: true },
      ],
    });

    test(`redirects ${role} to /no-access`, async ({ page }) => {
      await page.goto('/admin/providers');
      await expect(page).toHaveURL(/\/no-access$/);
      await expect(
        page.getByRole('heading', { name: 'Providers', exact: true }),
      ).toHaveCount(0);
    });
  });
}
