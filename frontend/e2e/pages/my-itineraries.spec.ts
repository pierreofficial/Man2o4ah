import { randomUUID } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import { expect, test } from '../support/fixtures';

test.use({ role: 'user' });

async function deleteItinerary(
  request: APIRequestContext,
  id: string,
): Promise<void> {
  const res = await request.delete(`/api/itineraries/${id}`);
  expect([200, 204, 404]).toContain(res.status());
}

test.describe('my itineraries', () => {
  // The planner page (/itineraries/[id]) is not built yet, so opening it is a 404.
  test.use({
    expectedNetworkErrors: [
      { url: /^\/itineraries\/[a-f0-9]{24}$/, status: 404 },
    ],
  });

  test('creates an itinerary from the dialog and opens the planner', async ({
    page,
  }) => {
    const marker = `New itinerary ${randomUUID().slice(0, 8)}`;
    await page.goto('/itineraries');
    await page.getByRole('button', { name: 'New itinerary' }).click();

    const dialog = page.getByRole('dialog', { name: 'New itinerary' });
    await dialog.getByLabel('Title').fill(marker);
    await dialog
      .getByRole('checkbox', { name: 'Egypt' })
      .check({ force: true });
    await dialog.getByLabel('Start date').fill('2027-05-01');
    await dialog.getByRole('button', { name: 'Create itinerary' }).click();

    await expect(page).toHaveURL(/\/itineraries\/[a-f0-9]{24}$/);
    const id = new URL(page.url()).pathname.split('/').at(-1);
    if (id) await deleteItinerary(page.request, id);
  });

  test('deletes an itinerary only after confirmation', async ({
    page,
    api,
    request,
  }) => {
    const marker = `Delete me ${randomUUID().slice(0, 8)}`;
    const created = await api.createItinerary({
      title: marker,
      countryCodes: ['EG'],
      startDate: '2027-05-02',
    });

    try {
      await page.goto('/itineraries');
      const item = page.getByRole('listitem').filter({ hasText: marker });
      await expect(item).toBeVisible();

      await item.getByRole('button', { name: `Delete ${marker}` }).click();
      await expect(
        page.getByRole('dialog', { name: 'Delete this itinerary?' }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Delete itinerary' }).click();

      await expect(item).toHaveCount(0);
    } finally {
      await deleteItinerary(request, created._id);
    }
  });
});
