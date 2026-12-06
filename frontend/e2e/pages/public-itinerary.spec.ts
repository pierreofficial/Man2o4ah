import { randomUUID } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import type { TestApi } from '../support/api';
import { expect, test } from '../support/fixtures';

test.use({ role: 'user' });

async function createPublicItinerary(
  api: TestApi,
  request: APIRequestContext,
  input: { title: string; cityIds?: string[] },
): Promise<{
  id: string;
  ownerId: string;
  dayIds: string[];
}> {
  const { title, cityIds = ['cairo', 'dubai'] } = input;
  const created = await api.createItinerary({
    title,
    countryCodes: ['EG'],
    startDate: '2027-04-01',
  });
  const dayIds: string[] = [];
  for (const cityId of cityIds) {
    const res = await request.post(`/api/itineraries/${created._id}/days`, {
      data: { cityId },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    const day = (await res.json()) as { _id: string };
    dayIds.push(day._id);
  }
  const patched = await request.patch(`/api/itineraries/${created._id}`, {
    data: { visibility: 'public' },
  });
  expect(patched.ok(), await patched.text()).toBeTruthy();
  return { id: created._id, ownerId: created.ownerId, dayIds };
}

async function deleteItinerary(
  request: APIRequestContext,
  id: string,
): Promise<void> {
  const res = await request.delete(`/api/itineraries/${id}`);
  expect([204, 404]).toContain(res.status());
}

test('renders the public itinerary days grouped by city with details', async ({
  page,
  api,
  request,
}) => {
  const marker = `Public page ${randomUUID().slice(0, 8)}`;
  const created = await createPublicItinerary(api, request, { title: marker });

  try {
    const activity = await request.post(
      `/api/itineraries/${created.id}/days/${created.dayIds[0]}/activities`,
      {
        data: {
          name: 'Pyramids tour',
          description: 'Guided tour of the pyramids',
          time: '09:30',
          cost: { amountMinor: 2000, currency: 'EGP' },
        },
      },
    );
    expect(activity.ok(), await activity.text()).toBeTruthy();
    const budgetEntry = await request.post(
      `/api/itineraries/${created.id}/days/${created.dayIds[0]}/budgets`,
      {
        data: {
          category: 'food',
          amountMinor: 1500,
          currency: 'EGP',
          note: 'Lunch',
        },
      },
    );
    expect(budgetEntry.ok(), await budgetEntry.text()).toBeTruthy();
    const transport = await request.post(
      `/api/itineraries/${created.id}/transport-costs`,
      {
        data: {
          dayId: created.dayIds[1],
          mode: 'train',
          fromCityId: 'cairo',
          toCityId: 'dubai',
          amountMinor: 30000,
          currency: 'EGP',
        },
      },
    );
    expect(transport.ok(), await transport.text()).toBeTruthy();

    await page.goto(`/explore/${created.id}`);

    await expect(
      page.getByRole('heading', { level: 1, name: marker }),
    ).toBeVisible();
    await expect(
      page.locator(`a[href="/authors/${created.ownerId}"]`),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Plan' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: 'Cairo' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: 'Dubai' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 4, name: /Day 1/ }),
    ).toBeVisible();
    await expect(page.getByText('Pyramids tour')).toBeVisible();
    await expect(page.getByText('Guided tour of the pyramids')).toBeVisible();
    await expect(page.getByText(/Train Cairo → Dubai/)).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Budget' }),
    ).toBeVisible();
  } finally {
    await deleteItinerary(request, created.id);
  }
});

test.describe('clone', () => {
  // The planner page (/itineraries/[id]) is not built yet, so opening the clone is a 404.
  test.use({
    expectedNetworkErrors: [
      { url: /^\/itineraries\/[a-f0-9]{24}$/, status: 404 },
    ],
  });

  test('a signed-in user clones the itinerary and opens the new one', async ({
    page,
    api,
    request,
  }) => {
    const marker = `Clone page ${randomUUID().slice(0, 8)}`;
    const created = await createPublicItinerary(api, request, {
      title: marker,
    });
    let cloneId: string | null = null;

    try {
      await page.goto(`/explore/${created.id}`);
      await page
        .getByRole('button', { name: 'Clone to my itineraries' })
        .click();

      await expect(
        page.getByText('Itinerary cloned to your itineraries.'),
      ).toBeVisible();
      await expect(page).toHaveURL(/\/itineraries\/[a-f0-9]{24}$/);
      cloneId = new URL(page.url()).pathname.split('/').at(-1) ?? null;
    } finally {
      await deleteItinerary(request, created.id);
      if (cloneId) await deleteItinerary(request, cloneId);
    }
  });
});

test('reporting the itinerary once updates the action to Reported', async ({
  page,
  api,
  request,
}) => {
  const marker = `Report page ${randomUUID().slice(0, 8)}`;
  const created = await createPublicItinerary(api, request, { title: marker });

  try {
    await page.goto(`/explore/${created.id}`);
    await page.getByRole('button', { name: 'Report itinerary' }).click();
    const dialog = page.getByRole('dialog', { name: 'Report itinerary' });
    await dialog
      .getByLabel('Reason')
      .fill('This public plan contains spam content.');
    await dialog.getByRole('button', { name: 'Submit report' }).click();

    await expect(
      page.getByRole('button', { name: 'Reported itinerary' }),
    ).toBeVisible();
  } finally {
    await deleteItinerary(request, created.id);
  }
});

test.describe('not found', () => {
  test.use({
    expectedNetworkErrors: [{ url: /^\/explore\/[a-f0-9]{24}$/, status: 404 }],
  });

  test('a private itinerary renders 404', async ({ page, api, request }) => {
    const marker = `Private page ${randomUUID().slice(0, 8)}`;
    const created = await api.createItinerary({
      title: marker,
      countryCodes: ['EG'],
      startDate: '2027-04-01',
    });

    try {
      await page.goto(`/explore/${created._id}`);
      await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
    } finally {
      await deleteItinerary(request, created._id);
    }
  });
});
