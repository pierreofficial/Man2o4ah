import { randomUUID } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import type { Schemas } from '../../src/lib/api/types';
import type { TestApi } from '../support/api';
import { expect, test } from '../support/fixtures';

test.use({ role: 'user' });

/**
 * Creates a public itinerary owned by the signed-in test user. The search
 * endpoints only list public itineraries, and the API creates them private
 * (ITN-20), so the test flips the visibility itself.
 */
async function createPublicItinerary(
  api: TestApi,
  request: APIRequestContext,
  input: {
    title: string;
    countryCodes: string[];
    cityId?: string;
    days?: number;
  },
): Promise<Schemas['ItineraryResponseDto']> {
  const { title, countryCodes, cityId = 'cairo', days = 2 } = input;
  const created = await api.createItinerary({
    title,
    countryCodes,
    startDate: '2027-04-01',
  });
  for (let day = 0; day < days; day += 1) {
    const res = await request.post(`/api/itineraries/${created._id}/days`, {
      data: { cityId },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }
  const patched = await request.patch(`/api/itineraries/${created._id}`, {
    data: { visibility: 'public' },
  });
  expect(patched.ok(), await patched.text()).toBeTruthy();
  return created;
}

async function deleteItinerary(
  request: APIRequestContext,
  id: string,
): Promise<void> {
  const res = await request.delete(`/api/itineraries/${id}`);
  expect([204, 404]).toContain(res.status());
}

test('searches public itineraries by keyword and shows the empty state', async ({
  page,
  api,
  request,
}) => {
  const marker = `Nile comet ${randomUUID().slice(0, 8)}`;
  const created = await createPublicItinerary(api, request, {
    title: marker,
    countryCodes: ['EG'],
    days: 3,
  });

  try {
    await page.goto(`/explore?q=${encodeURIComponent(marker)}`);

    await expect(page.getByLabel('Keyword')).toHaveValue(marker);
    const card = page.getByRole('link', { name: marker });
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute('href', `/explore/${created._id}`);
    await expect(card).toHaveAccessibleDescription(/Egypt · 3 days/);

    // DESIGN section 13: the page h1 is followed by card h2s, never a skipped level.
    await expect(
      page.getByRole('heading', { level: 2, name: marker }),
    ).toBeVisible();
    const headingLevels = await page
      .locator('h1, h2, h3, h4, h5, h6')
      .evaluateAll((nodes) => nodes.map((node) => Number(node.tagName[1])));
    expect(headingLevels[0]).toBe(1);
    expect(
      headingLevels.filter(
        (level, index) => index > 0 && level > headingLevels[index - 1] + 1,
      ),
      `heading order: ${headingLevels.join(' > ')}`,
    ).toEqual([]);

    // A keyword that matches nothing shows the empty state with a way out.
    await page.goto(`/explore?q=no-such-place-${randomUUID()}`);
    await expect(
      page.getByRole('heading', { name: 'No public itineraries' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Clear filters' }),
    ).toHaveAttribute('href', '/explore');
  } finally {
    await deleteItinerary(request, created._id);
  }
});

test('filters by country through the form, keeping the keyword', async ({
  page,
  api,
  request,
}) => {
  const marker = `Filter check ${randomUUID().slice(0, 8)}`;
  const egypt = await createPublicItinerary(api, request, {
    title: `${marker} EG`,
    countryCodes: ['EG'],
  });
  const france = await createPublicItinerary(api, request, {
    title: `${marker} FR`,
    countryCodes: ['FR'],
    cityId: 'paris',
  });

  try {
    await page.goto(`/explore?q=${encodeURIComponent(marker)}`);
    await expect(
      page.getByRole('link', { name: `${marker} EG` }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: `${marker} FR` }),
    ).toBeVisible();

    await page.getByLabel('Country').selectOption({ label: 'Egypt' });
    await page.getByRole('button', { name: 'Search' }).click();

    await expect(page).toHaveURL(
      (url) =>
        url.pathname === '/explore' &&
        url.searchParams.get('q') === marker &&
        url.searchParams.get('country') === 'EG',
    );
    await expect(
      page.getByRole('link', { name: `${marker} EG` }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: `${marker} FR` })).toHaveCount(
      0,
    );
  } finally {
    await deleteItinerary(request, egypt._id);
    await deleteItinerary(request, france._id);
  }
});

test('a minimum length above the maximum shows an inline error and stays', async ({
  page,
}) => {
  await page.goto('/explore');
  await page.getByLabel('Min days').fill('9');
  await page.getByLabel('Max days').fill('3');
  await page.getByRole('button', { name: 'Search' }).click();

  await expect(
    page
      .getByRole('form', { name: 'Filter public itineraries' })
      .getByRole('alert'),
  ).toHaveText(
    'The minimum number of days must be less than or equal to the maximum number of days.',
  );
  await expect(page).toHaveURL('/explore');
});

test('resets filters when the URL changes (Clear filters and back)', async ({
  page,
}) => {
  await page.goto('/explore?q=no-such-place');
  await expect(page.getByLabel('Keyword')).toHaveValue('no-such-place');

  await page.getByRole('link', { name: 'Clear filters' }).click();
  await expect(page).toHaveURL('/explore');
  await expect(page.getByLabel('Keyword')).toHaveValue('');

  await page.goBack();
  await expect(page).toHaveURL('/explore?q=no-such-place');
  await expect(page.getByLabel('Keyword')).toHaveValue('no-such-place');
});

test.describe('mobile filters', () => {
  test.use({ viewport: { width: 375, height: 520 } });

  test('open in a drawer with a sticky "Show {resultCount} results" action', async ({
    page,
    api,
    request,
  }) => {
    const marker = `Drawer ${randomUUID().slice(0, 8)}`;
    const created = await createPublicItinerary(api, request, {
      title: marker,
      countryCodes: ['EG'],
      days: 2,
    });

    try {
      await page.goto(`/explore?q=${encodeURIComponent(marker)}`);
      await expect(page.getByRole('link', { name: marker })).toBeVisible();

      // Filters live behind one trigger, not in a long page above the results.
      await page.getByRole('button', { name: 'Filters' }).click();
      const drawer = page.getByRole('dialog', { name: 'Filters' });
      await expect(drawer).toBeVisible();
      for (const label of [
        'Keyword',
        'Country',
        'City',
        'Min days',
        'Max days',
      ]) {
        await expect(drawer.getByLabel(label)).toBeVisible();
      }

      const action = drawer.getByRole('button', {
        name: /^Show \d+ results$/,
      });
      await expect(drawer.getByTestId('filter-drawer-action')).toHaveCSS(
        'position',
        'sticky',
      );
      await expect(action).toBeInViewport({ ratio: 1 });

      // The sticky action applies the filters and closes the drawer.
      await drawer.getByLabel('Min days').fill('1');
      await action.click();
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === '/explore' &&
          url.searchParams.get('q') === marker &&
          url.searchParams.get('minDays') === '1',
      );
      await expect(page.getByRole('dialog')).toHaveCount(0);
    } finally {
      await deleteItinerary(request, created._id);
    }
  });
});

test('clicking an itinerary card opens its public page (P07)', async ({
  page,
  api,
  request,
}) => {
  const marker = `Card click ${randomUUID().slice(0, 8)}`;
  const created = await createPublicItinerary(api, request, {
    title: marker,
    countryCodes: ['EG'],
    days: 4,
  });

  try {
    await page.goto(`/explore?q=${encodeURIComponent(marker)}`);
    await page.getByRole('link', { name: marker }).click();

    await expect(page).toHaveURL(`/explore/${created._id}`);
    await expect(
      page.getByRole('heading', { level: 1, name: marker }),
    ).toBeVisible();
    await expect(page.getByText('Day 1')).toBeVisible();
    await expect(page.getByText('Day 4')).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Back to Explore' }),
    ).toHaveAttribute('href', '/explore');
  } finally {
    await deleteItinerary(request, created._id);
  }
});
