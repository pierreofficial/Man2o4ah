import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { Duration } from './duration';

/** Cairo 21:30 → Dubai 03:45 the next day: the local clocks differ by 6h15m. */
const overnight = {
  startIso: '2027-01-12T19:30:00Z',
  endIso: '2027-01-12T23:45:00Z',
};

describe('Duration', () => {
  it('computes the duration from the instants and says it in words', async () => {
    const { container } = render(<Duration {...overnight} />);
    const visible = screen.getByText('4h 15m');
    expect(visible).toHaveClass('num');
    expect(visible).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('4 hours 15 minutes')).toHaveClass(
      'visually-hidden',
    );
    expect(container.querySelector('svg')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('can show the plane icon, hidden from screen readers', async () => {
    const { container } = render(<Duration {...overnight} icon />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveClass('lucide-plane');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(await axe(container)).toHaveNoViolations();
  });
});
