import type { APIRequestContext } from '@playwright/test';
import type { Me, Schemas } from '../../src/lib/api/types';
import { authFile } from '../support/accounts';
import { TestApi } from '../support/api';
import { checkPage } from '../support/checks';
import { expect, test } from '../support/fixtures';

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function hotelId(request: APIRequestContext) {
  const response = await request.get('/api/auth/me');
  expect(response.status()).toBe(200);
  const me: Me = await response.json();
  if (me.moderatorOf?.providerType !== 'hotel')
    throw new Error('Expected assigned hotel');
  return me.moderatorOf.providerId;
}

test.describe('room management', () => {
  test.use({ role: 'hotel_moderator' });

  test('edits details, adds inclusive bookable dates, persists and removes a block, then confirms deactivate and delete', async ({
    page,
    request,
    api,
  }) => {
    const hotel = await hotelId(request);
    const room = await api.createRoom(hotel, {
      name: `manage-${crypto.randomUUID()}`,
      type: 'Double',
      beds: 1,
      maxOccupancy: 2,
      pricePerNightMinor: 1250,
    });
    const url = `/moderator/hotel/rooms/${room._id}`;
    await page.goto(url);
    await expect(page).toHaveTitle('Room management | Voyara');
    await expect(page.getByLabel('Price per night (USD)')).toHaveValue('12.50');
    await page.getByLabel('Beds', { exact: true }).fill('2');
    await page.getByLabel('Maximum guests').fill('3');
    await page.getByLabel('Price per night (USD)').fill('45.29');
    await page.getByRole('button', { name: 'Save room details' }).click();
    await expect(
      page.getByText('Room details saved', { exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Beds', { exact: true })).toHaveValue('2');
    await expect(page.getByLabel('Price per night (USD)')).toHaveValue('45.29');

    await page.getByRole('button', { name: 'Add bookable range' }).click();
    await page
      .getByLabel('First bookable night 1', { exact: true })
      .fill(day(20));
    await page
      .getByLabel('Last bookable night 1', { exact: true })
      .fill(day(25));
    await page.getByRole('button', { name: 'Save bookable dates' }).click();
    await expect(
      page.getByText('Bookable dates saved', { exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByLabel('Last bookable night 1', { exact: true }),
    ).toHaveValue(day(25));

    await page.getByLabel('First blocked night').fill(day(21));
    await page.getByLabel('Last blocked night').fill(day(22));
    await page
      .getByRole('button', { name: 'Block dates', exact: true })
      .click();
    await page
      .getByRole('dialog', { name: 'Block these dates?' })
      .getByRole('button', { name: 'Block dates', exact: true })
      .click();
    await expect(
      page.getByText('Dates blocked', { exact: true }),
    ).toBeVisible();
    const table = page.getByRole('table', { name: 'Saved room blocks' });
    await expect(table.locator('tbody tr')).toHaveCount(1);
    await expect(
      table.getByRole('button', { name: 'Remove block' }),
    ).toBeVisible();
    await page.reload();
    await expect(
      table.getByRole('button', { name: 'Remove block' }),
    ).toBeVisible();
    const storedResponse = await request.get(
      `/api/hotels/${hotel}/rooms/${room._id}/blocks`,
    );
    expect(storedResponse.status()).toBe(200);
    const stored: Schemas['PaginatedRoomBlocksResponseDto'] =
      await storedResponse.json();
    expect(stored.items).toEqual([
      { blockId: expect.any(String), fromDate: day(21), toDate: day(22) },
    ]);
    await checkPage(page);

    await table.getByRole('button', { name: 'Remove block' }).click();
    await page
      .getByRole('dialog', { name: 'Remove this block?' })
      .getByRole('button', { name: 'Remove block' })
      .click();
    await expect(
      page.getByText('Block removed', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('No blocked dates.', { exact: true }),
    ).toBeVisible();

    await page
      .getByRole('button', { name: 'Deactivate room', exact: true })
      .click();
    const deactivate = page.getByRole('dialog', {
      name: 'Deactivate this room?',
    });
    await deactivate.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Active', { exact: true })).toBeVisible();
    await page
      .getByRole('button', { name: 'Deactivate room', exact: true })
      .click();
    await deactivate
      .getByRole('button', { name: 'Deactivate room', exact: true })
      .click();
    await expect(
      page.getByText('Room deactivated', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Inactive', { exact: true })).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Deactivate room', exact: true }),
    ).toBeDisabled();

    await page
      .getByRole('button', { name: 'Delete room', exact: true })
      .click();
    const deletion = page.getByRole('dialog', { name: 'Delete this room?' });
    await deletion.getByRole('button', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(url);
    await page
      .getByRole('button', { name: 'Delete room', exact: true })
      .click();
    await deletion
      .getByRole('button', { name: 'Delete room', exact: true })
      .click();
    await expect(page).toHaveURL('/moderator/hotel/rooms');
    await expect(
      page.getByRole('heading', { name: 'Rooms', exact: true }),
    ).toBeVisible();
    const missing = await request.get(url);
    expect(await missing.text()).toContain('Room not found');
    const missingBlocks = await request.get(
      `/api/hotels/${hotel}/rooms/${room._id}/blocks`,
    );
    expect(missingBlocks.status()).toBe(404);
  });

  test('paginates ranges and persisted blocks by ten and recovers after removing the last block on page two', async ({
    page,
    request,
    api,
  }) => {
    const hotel = await hotelId(request);
    const room = await api.createRoom(hotel, {
      name: `paging-${crypto.randomUUID()}`,
      type: 'Double',
      beds: 1,
      maxOccupancy: 2,
      pricePerNightMinor: 1250,
    });
    const ranges = Array.from({ length: 11 }, (_, index) => ({
      fromDate: day(60 + index * 3),
      toDate: day(60 + index * 3),
    }));
    await api.setAvailability(hotel, room._id, ranges);
    for (const range of ranges) {
      const response = await request.patch(
        `/api/hotels/${hotel}/rooms/${room._id}/availability`,
        { data: { op: 'BLOCK', ...range } },
      );
      expect(response.status()).toBe(200);
    }
    await page.goto(`/moderator/hotel/rooms/${room._id}?other=a&other=b`);
    const bookable = page.getByRole('group', { name: 'Edit bookable dates' });
    await expect(bookable.locator('input[type=date]')).toHaveCount(20);
    await expect(
      page.getByLabel('First bookable night 11', { exact: true }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Next ranges' }).click();
    await expect(bookable.locator('input[type=date]')).toHaveCount(2);
    await expect(
      page.getByLabel('First bookable night 11', { exact: true }),
    ).toHaveValue(ranges[10].fromDate);
    await page.getByRole('button', { name: 'Previous ranges' }).click();
    await page.getByRole('button', { name: 'Save bookable dates' }).click();
    await expect(
      page.getByText('Bookable dates saved', { exact: true }),
    ).toBeVisible();
    const table = page.getByRole('table', { name: 'Saved room blocks' });
    await expect(table.locator('tbody tr')).toHaveCount(10);
    await page
      .getByRole('navigation', { name: 'Blocked dates pagination' })
      .getByRole('link', { name: 'Next' })
      .click();
    await expect(page).toHaveURL(
      `/moderator/hotel/rooms/${room._id}?other=a&other=b&blocksPage=2`,
    );
    await expect(table.locator('tbody tr')).toHaveCount(1);
    await page.reload();
    await expect(table.locator('tbody tr')).toHaveCount(1);
    await table.getByRole('button', { name: 'Remove block' }).click();
    await page
      .getByRole('dialog', { name: 'Remove this block?' })
      .getByRole('button', { name: 'Remove block' })
      .click();
    await expect(page).toHaveURL(
      `/moderator/hotel/rooms/${room._id}?other=a&other=b&blocksPage=1`,
    );
    await expect(table.locator('tbody tr')).toHaveCount(10);
    const response = await request.get(
      `/api/hotels/${hotel}/rooms/${room._id}/blocks`,
    );
    expect(response.status()).toBe(200);
    const saved: Schemas['PaginatedRoomBlocksResponseDto'] =
      await response.json();
    expect(saved.total).toBe(10);
    await checkPage(page);
  });

  test.describe('reservation conflicts', () => {
    test.use({
      expectedNetworkErrors: [
        [
          {
            url: /^\/api\/hotels\/[a-f0-9]{24}\/rooms\/[a-f0-9]{24}\/availability$/,
            method: 'PATCH',
            status: 409,
            required: true,
          },
          {
            url: /^\/api\/hotels\/[a-f0-9]{24}\/rooms\/[a-f0-9]{24}$/,
            method: 'PATCH',
            status: 409,
            required: true,
          },
        ],
        { scope: 'test' },
      ],
    });

    test('names a pending reservation on block, availability removal and deactivation refusals without changing it', async ({
      page,
      request,
      api,
      playwright,
    }) => {
      const hotel = await hotelId(request);
      const room = await api.createRoom(hotel, {
        name: `conflict-${crypto.randomUUID()}`,
        type: 'Double',
        beds: 1,
        maxOccupancy: 2,
        pricePerNightMinor: 1250,
      });
      await api.setAvailability(hotel, room._id, [
        { fromDate: day(30), toDate: day(35) },
      ]);
      const traveler = await playwright.request.newContext({
        baseURL: 'http://localhost:3000',
        storageState: authFile('user'),
      });
      try {
        const hold = await new TestApi(traveler).holdHotel({
          hotelId: hotel,
          checkInDate: day(31),
          checkOutDate: day(32),
          rooms: [{ roomId: room._id, adults: 1, childAges: [] }],
        });
        await page.goto(`/moderator/hotel/rooms/${room._id}`);
        await expect(
          page.getByRole('button', { name: 'Delete room', exact: true }),
        ).toBeDisabled();
        await page.getByLabel('Price per night (USD)').fill('29.99');
        await page.getByRole('button', { name: 'Save room details' }).click();
        await expect(
          page.getByText('Room details saved', { exact: true }),
        ).toBeVisible();
        await page.reload();
        await expect(page.getByLabel('Price per night (USD)')).toHaveValue(
          '29.99',
        );
        await page.getByLabel('First blocked night').fill(day(31));
        await page.getByLabel('Last blocked night').fill(day(31));
        await page
          .getByRole('button', { name: 'Block dates', exact: true })
          .click();
        const blockDialog = page.getByRole('dialog', {
          name: 'Block these dates?',
        });
        await blockDialog
          .getByRole('button', { name: 'Block dates', exact: true })
          .click();
        await expect(
          page.getByText(`Reservation: ${hold.reservationId} on ${day(31)}`, {
            exact: true,
          }),
        ).toBeVisible();
        await blockDialog.getByRole('button', { name: 'Cancel' }).click();
        await page
          .getByRole('button', { name: 'Remove range 1', exact: true })
          .click();
        await page.getByRole('button', { name: 'Save bookable dates' }).click();
        await expect(
          page.getByText('Availability cannot exclude reserved nights', {
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          page
            .getByRole('region', { name: 'Bookable dates' })
            .getByText(`Reservation: ${hold.reservationId} on ${day(31)}`, {
              exact: true,
            }),
        ).toBeVisible();
        await page
          .getByRole('button', { name: 'Deactivate room', exact: true })
          .click();
        const dialog = page.getByRole('dialog', {
          name: 'Deactivate this room?',
        });
        await dialog
          .getByRole('button', { name: 'Deactivate room', exact: true })
          .click();
        await expect(
          dialog.getByText(`Reservation: ${hold.reservationId} on ${day(31)}`, {
            exact: true,
          }),
        ).toBeVisible();
        await checkPage(page);
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await page.reload();
        await expect(
          page.getByLabel('First bookable night 1', { exact: true }),
        ).toHaveValue(day(30));
        await expect(page.getByText('Active', { exact: true })).toBeVisible();
        const reservation = await traveler.get(
          `/api/hotel-bookings/${hold.reservationId}`,
        );
        expect(reservation.status()).toBe(200);
        const saved: Schemas['HotelReservationDetailResponseDto'] =
          await reservation.json();
        expect(saved.status).toBe('pending_payment');
        expect(saved.rooms[0].pricePerNightMinor).toBe(1250);
      } finally {
        await traveler.dispose();
      }
    });
  });
});

test('guests and other roles cannot access room management', async ({
  page,
  request,
  playwright,
}) => {
  const path = '/moderator/hotel/rooms/000000000000000000000001';
  const guest = await request.get(path, { maxRedirects: 0 });
  expect(guest.status()).toBe(307);
  expect(new URL(guest.headers().location, guest.url()).pathname).toBe(
    '/login',
  );
  for (const role of ['user', 'admin', 'airline_moderator'] as const) {
    const other = await playwright.request.newContext({
      baseURL: 'http://localhost:3000',
      storageState: authFile(role),
    });
    try {
      const response = await other.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      const denied = new URL(response.headers().location, response.url());
      expect(denied.pathname).toBe('/no-access');
      expect(denied.searchParams.get('role')).toBe('hotel_moderator');
    } finally {
      await other.dispose();
    }
  }
  await page.goto('/');
});
