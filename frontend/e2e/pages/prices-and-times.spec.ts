import { expect, test } from '../support/fixtures';

test.use({ role: 'user' });

const PREVIEW = '/dev/components/prices';

test('amounts keep their currency and flight times use the airport zone', async ({
  page,
}) => {
  await page.goto(PREVIEW);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Prices and times preview' }),
  ).toBeVisible();

  const price = page.getByTestId('price');
  await expect(price.getByText('$1,180.00')).toHaveCount(2);
  await expect(price).toContainText('From $1,180.00 / night');
  const others = page.getByTestId('price-other-currencies');
  await expect(others.getByText('¥5,000')).toBeVisible();
  await expect(others.getByText(/^KWD\s1,234\.567$/)).toBeVisible();

  const times = page.getByTestId('flight-times').locator('time');
  await expect(times.nth(0)).toHaveText('CAI 09:40 Jan 12 GMT+2');
  await expect(times.nth(1)).toHaveText('DXB 15:10 Jan 12 GMT+4');

  const overnight = page.getByTestId('overnight');
  const arrival = overnight.locator('time').nth(1);
  await expect(arrival).toContainText('03:45');
  await expect(arrival).toContainText('Jan 13');
  await expect(arrival.getByText('+1', { exact: true })).toBeVisible();
  await expect(arrival.getByText('arrives the next day')).toBeAttached();
  await expect(overnight.getByText('4h 15m', { exact: true })).toBeVisible();
  await expect(overnight.getByText('4 hours 15 minutes')).toBeAttached();

  await expect(page.getByTestId('timestamp-labelled')).toHaveText(
    'Jan 12, 2027, 09:40 (Cairo time)',
  );
  await expect(page.getByTestId('timestamp-unlabelled')).toHaveText(
    'Jan 12, 2027, 09:40',
  );
});
