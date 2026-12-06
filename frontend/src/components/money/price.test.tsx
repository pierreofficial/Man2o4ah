import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { Price } from './price';

describe('Price', () => {
  it('shows the amount in the currency it was given, as tabular figures', async () => {
    const { container } = render(<Price amountMinor={118000} currency="USD" />);
    expect(container.textContent).toBe('$1,180.00');
    expect(container.querySelector('.num')).toHaveTextContent('$1,180.00');
    expect(container.firstElementChild?.tagName).toBe('SPAN');
    expect(container.childElementCount).toBe(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows another currency without converting it', () => {
    const { container } = render(<Price amountMinor={5000} currency="JPY" />);
    expect(container.textContent).toBe('¥5,000');
  });

  it('adds a prefix and a suffix as captions around the amount', async () => {
    const { container, getByText } = render(
      <Price
        amountMinor={118000}
        currency="USD"
        prefix="From"
        suffix="/ night"
      />,
    );
    expect(container.textContent).toBe('From $1,180.00 / night');
    expect(getByText('From')).toHaveClass('type-caption');
    expect(getByText('/ night')).toHaveClass('type-caption');
    expect(await axe(container)).toHaveNoViolations();
  });

  it.each([
    ['md', undefined],
    ['lg', 'type-price'],
    ['xl', 'type-price-lg'],
  ] as const)('keeps the same text at size %s', (size, typeClass) => {
    const { container } = render(
      <Price amountMinor={118000} currency="USD" size={size} />,
    );
    expect(container.textContent).toBe('$1,180.00');
    const amount = container.querySelector('.num')!;
    if (typeClass) expect(amount).toHaveClass(typeClass);
    else expect(amount.className).not.toMatch(/type-price/);
  });

  it('has no default currency', () => {
    // @ts-expect-error `currency` is required: every caller passes the one the API gave it.
    const missing = <Price amountMinor={100} />;
    expect(missing.type).toBe(Price);
  });
});
