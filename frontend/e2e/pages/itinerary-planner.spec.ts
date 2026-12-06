import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import type { APIRequestContext } from '@playwright/test';
import { formatMoney } from '../../src/lib/format';
import { authFile } from '../support/accounts';
import { expect, test } from '../support/fixtures';

test.use({ role: 'user' });

// A valid 1x1 PNG for the activity image upload.
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function addDay(
  request: APIRequestContext,
  itineraryId: string,
  cityId: string,
): Promise<string> {
  const res = await request.post(`/api/itineraries/${itineraryId}/days`, {
    data: { cityId },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return ((await res.json()) as { _id: string })._id;
}

async function deleteItinerary(
  request: APIRequestContext,
  id: string,
): Promise<void> {
  const res = await request.delete(`/api/itineraries/${id}`);
  expect([200, 204, 404]).toContain(res.status());
}

test('adds days, an activity with an image, and reorders the days', async ({
  page,
  api,
  request,
}, testInfo) => {
  const marker = `Planner ${randomUUID().slice(0, 8)}`;
  const created = await api.createItinerary({
    title: marker,
    countryCodes: ['EG'],
    startDate: '2027-06-01',
  });

  try {
    await page.goto(`/itineraries/${created._id}`);
    await page.getByRole('button', { name: 'Add day' }).click();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Cairo' }),
    ).toBeVisible();

    await page.getByLabel('New day city').selectOption({ label: 'Dubai' });
    await page.getByRole('button', { name: 'Add day' }).click();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Dubai' }),
    ).toBeVisible();

    await page.getByRole('button', { name: /^Day 1 / }).click();
    await page.getByRole('button', { name: 'Add activity' }).click();
    await page.getByLabel('Activity name').fill('Pyramids tour');
    await page.getByLabel('Time').fill('09:30');
    await page.getByLabel('Amount').fill('20');
    await page.getByLabel('Currency').fill('USD');
    await page.getByLabel('Description').fill('Guided tour of the pyramids');
    await page.getByRole('button', { name: 'Add activity' }).click();

    const activity = page
      .getByRole('listitem')
      .filter({ hasText: 'Pyramids tour' });
    await expect(activity).toBeVisible();

    const imagePath = testInfo.outputPath('tiny.png');
    writeFileSync(imagePath, TINY_PNG);
    await activity.locator('input[type=file]').setInputFiles(imagePath);
    const savedImage = activity.locator('img[src^="/uploads/"]');
    await expect(savedImage).toHaveCount(1);
    const imageUrl = await savedImage.getAttribute('src');
    expect(imageUrl).toBeTruthy();
    const imageResponse = await request.get(imageUrl!);
    expect(imageResponse.status(), imageUrl!).toBe(200);

    await page.getByRole('button', { name: 'Move day 2 up' }).click();
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(
      'Dubai',
    );
  } finally {
    await deleteItinerary(request, created._id);
  }
});

test('switches to the budget view with the summary total', async ({
  page,
  api,
  request,
}) => {
  const marker = `Budget ${randomUUID().slice(0, 8)}`;
  const created = await api.createItinerary({
    title: marker,
    countryCodes: ['EG'],
    startDate: '2027-06-01',
  });

  try {
    const dayId = await addDay(request, created._id, 'cairo');
    await request.post(
      `/api/itineraries/${created._id}/days/${dayId}/activities`,
      {
        data: {
          name: 'Museum',
          cost: { amountMinor: 2000, currency: 'USD' },
        },
      },
    );
    await request.post(
      `/api/itineraries/${created._id}/days/${dayId}/budgets`,
      {
        data: {
          category: 'food',
          amountMinor: 1000,
          currency: 'USD',
          note: 'Lunch',
        },
      },
    );
    const summary = (await (
      await request.get(`/api/itineraries/${created._id}/budget-summary`)
    ).json()) as { total: { amountMinor: number; currency: string } };

    await page.goto(`/itineraries/${created._id}`);
    await page.getByRole('tab', { name: 'Budget' }).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('view') === 'budget',
    );
    await expect(
      page.getByRole('heading', { level: 2, name: 'Budget' }),
    ).toBeVisible();
    await expect(page.getByTestId('budget-total')).toContainText(
      formatMoney(summary.total.amountMinor, summary.total.currency),
    );
  } finally {
    await deleteItinerary(request, created._id);
  }
});

test('publishes the itinerary, lists it on explore and downloads the PDF', async ({
  page,
  api,
  request,
}) => {
  const marker = `Publish ${randomUUID().slice(0, 8)}`;
  const created = await api.createItinerary({
    title: marker,
    countryCodes: ['EG'],
    startDate: '2027-06-01',
  });

  try {
    await addDay(request, created._id, 'cairo');
    await page.goto(`/itineraries/${created._id}`);
    await page.getByRole('button', { name: 'Make public' }).click();

    await expect(
      page.getByRole('link', { name: 'View public page' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Make private' }),
    ).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Export PDF' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);

    await page.goto(`/explore?q=${encodeURIComponent(marker)}`);
    await expect(page.getByRole('link', { name: marker })).toBeVisible();
  } finally {
    await deleteItinerary(request, created._id);
  }
});

test.describe('another user', () => {
  test.use({
    expectedNetworkErrors: [
      { url: /^\/itineraries\/[a-f0-9]{24}$/, status: 404 },
    ],
  });

  test("another user's itinerary renders 404", async ({ page, browser }) => {
    const baseURL = test.info().project.use.baseURL as string;
    const adminContext = await browser.newContext({
      storageState: authFile('admin'),
      baseURL,
    });
    const adminPage = await adminContext.newPage();
    const created = (await (
      await adminPage.request.post('/api/itineraries', {
        data: {
          title: `Admin ${randomUUID().slice(0, 8)}`,
          countryCodes: ['EG'],
          startDate: '2027-06-01',
        },
      })
    ).json()) as { _id: string };

    try {
      await page.goto(`/itineraries/${created._id}`);
      await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
    } finally {
      await adminPage.request.delete(`/api/itineraries/${created._id}`);
      await adminContext.close();
    }
  });
});
