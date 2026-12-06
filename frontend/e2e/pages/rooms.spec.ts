import type { APIRequestContext, Page } from '@playwright/test';
import type { Me, Schemas } from '../../src/lib/api/types';
import { authFile } from '../support/accounts';
import { checkPage } from '../support/checks';
import { expect, test } from '../support/fixtures';

async function roomsPath(request: APIRequestContext) {
  const response = await request.get('/api/auth/me');
  expect(response.status()).toBe(200);
  const me: Me = await response.json();
  if (me.moderatorOf?.providerType !== 'hotel')
    throw new Error('Expected assigned hotel');
  return `/api/hotels/${me.moderatorOf.providerId}/rooms`;
}

async function fillRoom(page: Page, name: string) {
  await page.getByRole('button', { name: 'Add room', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add room' });
  await dialog.getByLabel('Room number or name').fill(name);
  await dialog.getByLabel('Room type').fill('Deluxe King');
  await dialog.getByLabel('Beds', { exact: true }).fill('2');
  await dialog.getByLabel('Maximum guests').fill('3');
  await dialog.getByLabel('Price per night (USD)').fill('12.50');
  return dialog;
}

test.describe('hotel rooms', () => {
  test.use({ role: 'hotel_moderator' });

  test('adds a room with exact USD cents and paginates ten rows without losing criteria', async ({
    page,
    request,
    api,
  }) => {
    const path = await roomsPath(request);
    const initial = await request.get(`${path}?limit=10`);
    expect(initial.status()).toBe(200);
    const before: Schemas['PaginatedRoomsResponseDto'] = await initial.json();
    for (let count = before.total; count < 11; count++) {
      await api.createRoom(path.split('/')[3], {
        name: `paging-${crypto.randomUUID()}`,
        type: 'Standard',
        beds: 1,
        maxOccupancy: 1,
        pricePerNightMinor: 2000,
      });
    }
    await page.goto('/moderator/hotel/rooms?other=retained');
    await expect(page).toHaveTitle('Rooms | Voyara');
    await expect(
      page.getByRole('link', { name: 'Rooms', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    const name = `Room-${crypto.randomUUID()}`;
    const dialog = await fillRoom(page, name);
    await checkPage(page);
    const savedResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname === path,
    );
    await dialog.getByRole('button', { name: 'Add room', exact: true }).click();
    const saved = await savedResponse;
    expect(saved.status()).toBe(201);
    const room: Schemas['RoomResponseDto'] = await saved.json();
    expect(room).toMatchObject({
      name: name.toLowerCase(),
      type: 'Deluxe King',
      beds: 2,
      maxOccupancy: 3,
      pricePerNightMinor: 1250,
      isActive: true,
    });
    await expect(page.getByText('Room added', { exact: true })).toBeVisible();
    await expect(dialog).not.toBeVisible();
    const table = page.getByRole('table', { name: 'Hotel rooms' });
    await expect(table.locator('tbody tr')).toHaveCount(10);
    const firstIds = await table
      .locator('tbody a')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    await page.getByRole('link', { name: 'Next', exact: true }).click();
    await expect(page).toHaveURL(/other=retained&page=2$/);
    await expect(
      page
        .getByRole('navigation', { name: 'Rooms pagination' })
        .getByText(/^Page 2 of /),
    ).toBeVisible();
    await expect(table.locator('tbody a').first()).toBeVisible();
    const secondIds = await table
      .locator('tbody a')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    expect(secondIds.length).toBeGreaterThan(0);
    expect(secondIds.length).toBeLessThanOrEqual(10);
    expect(secondIds.every((id) => !firstIds.includes(id))).toBe(true);
    await page.getByRole('link', { name: 'Previous', exact: true }).click();
    await expect(page).toHaveURL(/other=retained&page=1$/);
    await expect(table.locator('tbody tr')).toHaveCount(10);
    const last = await request.get(`${path}?limit=10`);
    expect(last.status()).toBe(200);
    const current: Schemas['PaginatedRoomsResponseDto'] = await last.json();
    await page.goto(`/moderator/hotel/rooms?page=${current.totalPages}`);
    const row = table.getByRole('row').filter({ hasText: name.toLowerCase() });
    await expect(row).toBeVisible();
    await expect(row.getByText('$12.50', { exact: true })).toBeVisible();
    await expect(row.getByRole('link')).toHaveAttribute(
      'href',
      `/moderator/hotel/rooms/${room._id}`,
    );
    await page.reload();
    await expect(row).toBeVisible();
  });

  test.describe('duplicate room number', () => {
    test.use({
      expectedNetworkErrors: [
        [
          {
            url: /^\/api\/hotels\/[a-f0-9]{24}\/rooms$/,
            method: 'POST',
            status: 409,
            required: true,
          },
        ],
        { scope: 'test' },
      ],
    });

    test('shows the case-insensitive collision on the name field and retains the other inputs', async ({
      page,
      request,
      api,
    }) => {
      const path = await roomsPath(request);
      const name = `duplicate-${crypto.randomUUID()}`;
      await api.createRoom(path.split('/')[3], {
        name,
        type: 'Standard',
        beds: 1,
        maxOccupancy: 1,
        pricePerNightMinor: 2000,
      });
      await page.goto('/moderator/hotel/rooms?page=1');
      const dialog = await fillRoom(page, ` ${name.toUpperCase()} `);
      const response = page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' &&
          new URL(response.url()).pathname === path,
      );
      await dialog
        .getByRole('button', { name: 'Add room', exact: true })
        .click();
      expect((await response).status()).toBe(409);
      await expect(
        dialog.getByText(/already exists in your hotel/),
      ).toBeVisible();
      await expect(dialog.getByLabel('Room number or name')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await expect(dialog.getByLabel('Room type')).toHaveValue('Deluxe King');
      await expect(dialog.getByLabel('Price per night (USD)')).toHaveValue(
        '12.50',
      );
      await expect(page).toHaveURL(/rooms\?page=1$/);
      await checkPage(page);
      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(
        page.getByRole('button', { name: 'Add room', exact: true }),
      ).toBeFocused();
    });
  });
});

test('only hotel moderators can open the rooms page', async ({
  page,
  request,
  playwright,
}) => {
  const guest = await request.get('/moderator/hotel/rooms', {
    maxRedirects: 0,
  });
  expect(guest.status()).toBe(307);
  expect(new URL(guest.headers().location, guest.url()).pathname).toBe(
    '/login',
  );
  for (const role of ['user', 'admin', 'airline_moderator'] as const) {
    const context = await playwright.request.newContext({
      baseURL: 'http://localhost:3000',
      storageState: authFile(role),
    });
    try {
      const response = await context.get('/moderator/hotel/rooms', {
        maxRedirects: 0,
      });
      expect(response.status()).toBe(307);
      const location = new URL(response.headers().location, response.url());
      expect(location.pathname).toBe('/no-access');
      expect(location.searchParams.get('role')).toBe('hotel_moderator');
      const denied = await context.get(location.toString());
      expect(denied.status()).toBe(200);
      expect(await denied.text()).toContain('No access');
      expect(await denied.text()).not.toContain('Add room');
    } finally {
      await context.dispose();
    }
  }
  await page.goto('/');
});
