import { expect, test } from '../support/fixtures';

test.describe('no access page', () => {
  test.describe('airline moderator opening a traveller page', () => {
    test.use({ role: 'airline_moderator' });

    // `/bookings` is not implemented on develop yet; `/blog/mine` is the
    // existing page that guards on the same `requireRole('user')`.
    test('shows the no-access page and a link to the airline dashboard', async ({
      page,
    }) => {
      await page.goto('/blog/mine');

      await expect(page).toHaveURL('/no-access?role=user');
      await expect(
        page.getByRole('heading', { name: 'This page is for travellers' }),
      ).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'Go to your home' }),
      ).toHaveAttribute('href', '/moderator/airline');
    });
  });

  test.describe('admin opening the hotel moderator area', () => {
    test.use({ role: 'admin' });

    test('shows the no-access page and a link to the admin dashboard', async ({
      page,
    }) => {
      await page.goto('/moderator/hotel');

      await expect(page).toHaveURL('/no-access?role=hotel_moderator');
      await expect(
        page.getByRole('heading', {
          name: 'This page is for hotel moderators',
        }),
      ).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'Go to your home' }),
      ).toHaveAttribute('href', '/admin');
    });
  });
});
