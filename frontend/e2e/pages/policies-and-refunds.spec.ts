import { expect, test } from '../support/fixtures';

test.use({ role: 'user' });

const PREVIEW = '/dev/components/policies';

test('policies, the refund preview and refund statuses render as the rules say', async ({
  page,
}) => {
  await page.goto(PREVIEW);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Policies and refunds preview',
    }),
  ).toBeVisible();

  const tiers = page.getByTestId('tiers').getByRole('listitem');
  await expect(tiers).toHaveText([
    '7 or more days before departure80% refund',
    '3–6 days before departure50% refund',
    'Less than 3 days before departure10% refund',
    'After departureNo refund',
  ]);

  const preview = page.getByTestId('refund-preview');
  await expect(preview).toContainText('3–6 days before departure');
  await expect(preview).toContainText('50% · $100.00');

  const baggage = page.getByTestId('baggage').getByRole('listitem');
  await expect(baggage.nth(0)).toContainText('$50.00 each');
  await expect(baggage.nth(1)).toContainText('Not available');

  await expect(page.getByTestId('check-in-out')).toContainText('from 14:00');

  const statuses = page.getByTestId('refund-status');
  for (const label of ['Refund pending', 'Refunded', 'Refund failed']) {
    await expect(statuses.getByText(label, { exact: true })).toBeVisible();
  }
});
