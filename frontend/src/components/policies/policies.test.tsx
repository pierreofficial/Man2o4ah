import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { BaggageRules } from './baggage-rules';
import { CheckInOut } from './check-in-out';
import { RefundPreview } from './refund-preview';
import { RefundStatus } from './refund-status';
import { TierList } from './tier-list';
import type { Tier } from './refund-tier';

const DAY = 86_400_000;
const DEPARTURE = '2027-03-20T10:00:00.000Z';
const before = (ms: number) => new Date(Date.parse(DEPARTURE) - ms);

const TIERS: Tier[] = [
  { daysBefore: 0, refundPercent: 10 },
  { daysBefore: 7, refundPercent: 80 },
  { daysBefore: 3, refundPercent: 50 },
];

function tierShown(container: HTMLElement): string | null {
  const dt = [...container.querySelectorAll('dt')].find(
    (d) => d.textContent === 'Cancellation tier',
  );
  return dt?.nextElementSibling?.textContent ?? null;
}

describe('TierList', () => {
  it('lists the tiers highest first, then where no refund applies', async () => {
    const { container } = render(<TierList tiers={TIERS} kind="flight" />);
    const rows = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(rows).toEqual([
      '7 or more days before departure80% refund',
      '3–6 days before departure50% refund',
      'Less than 3 days before departure10% refund',
      'After departureNo refund',
    ]);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('words hotel tiers by check-in', () => {
    render(
      <TierList tiers={[{ daysBefore: 2, refundPercent: 100 }]} kind="hotel" />,
    );
    expect(
      screen.getByText('2 or more days before check-in'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Less than 2 days before check-in'),
    ).toBeInTheDocument();
  });
});

describe('RefundPreview: tier text follows FLT-09 at the boundaries', () => {
  it.each([
    [
      'exactly 7 full days left',
      7 * DAY,
      80,
      '7 or more days before departure',
    ],
    ['1 ms under 7 days', 7 * DAY - 1, 50, '3–6 days before departure'],
    ['exactly 3 full days left', 3 * DAY, 50, '3–6 days before departure'],
    ['1 ms under 3 days', 3 * DAY - 1, 10, 'Less than 3 days before departure'],
    ['1 ms before departure', 1, 10, 'Less than 3 days before departure'],
    ['1 ms after departure', -1, 0, 'After departure'],
  ])('%s', (_, msBefore, percent, tierText) => {
    const { container } = render(
      <RefundPreview
        preview={{ percent, amountMinor: percent * 200, currency: 'USD' }}
        tiers={TIERS}
        startIso={DEPARTURE}
        kind="flight"
        now={before(msBefore)}
      />,
    );
    expect(tierShown(container)).toBe(tierText);
  });

  it('shows the percent and the amount the backend sent', async () => {
    const { container } = render(
      <RefundPreview
        preview={{ percent: 80, amountMinor: 16000, currency: 'USD' }}
        tiers={TIERS}
        startIso={DEPARTURE}
        kind="flight"
        now={before(10 * DAY)}
      />,
    );
    expect(container).toHaveTextContent('Refund80% · $160.00');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('counts hotel days to the check-in date at 00:00 UTC', () => {
    const { container } = render(
      <RefundPreview
        preview={{ percent: 50, amountMinor: 5000, currency: 'EUR' }}
        tiers={TIERS}
        startIso="2027-03-20"
        kind="hotel"
        now={new Date('2027-03-13T00:00:01Z')}
      />,
    );
    expect(tierShown(container)).toBe('3–6 days before check-in');
    expect(container).toHaveTextContent('€50.00');
  });

  it('hides the tier when the backend percent disagrees with it', () => {
    const { container } = render(
      <RefundPreview
        preview={{ percent: 50, amountMinor: 10000, currency: 'USD' }}
        tiers={TIERS}
        startIso={DEPARTURE}
        kind="flight"
        now={before(10 * DAY)}
      />,
    );
    expect(tierShown(container)).toBeNull();
    expect(container).toHaveTextContent('50% · $100.00');
  });
});

describe('BaggageRules', () => {
  const segment = {
    direction: 'outbound' as const,
    flightNumber: 'MS777',
    freeBags: 1,
    maxBagWeightKg: 23,
    extraBagPriceMinor: 5000,
    maxExtraBagsPerPassenger: 2,
  };

  it('shows each flight’s allowance and the extra bag price', async () => {
    const { container } = render(
      <BaggageRules
        segments={[
          segment,
          {
            ...segment,
            direction: 'return',
            flightNumber: 'MS778',
            freeBags: 0,
          },
        ]}
        currency="USD"
      />,
    );
    const [outbound, ret] = screen.getAllByRole('listitem');
    expect(outbound).toHaveTextContent('Outbound · MS777');
    expect(outbound).toHaveTextContent('Free checked bags1 bag');
    expect(outbound).toHaveTextContent('Max weight per bag23 kg');
    expect(outbound).toHaveTextContent(
      'Extra bags$50.00 each, up to 2 bags per passenger',
    );
    expect(ret).toHaveTextContent('Return · MS778');
    expect(ret).toHaveTextContent('Free checked bagsNone');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says when extra bags are not available', () => {
    render(
      <BaggageRules
        segments={[{ ...segment, maxExtraBagsPerPassenger: 0 }]}
        currency="USD"
      />,
    );
    expect(screen.getByRole('listitem')).toHaveTextContent(
      'Extra bagsNot available',
    );
  });
});

describe('CheckInOut', () => {
  it('shows the hotel’s times', async () => {
    const { container } = render(
      <CheckInOut checkInTime="14:00" checkOutTime="11:00" />,
    );
    expect(container).toHaveTextContent(
      'Check-infrom 14:00Check-outuntil 11:00',
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('RefundStatus', () => {
  it.each([
    ['pending', 'warning', 'Refund pending'],
    ['refunded', 'success', 'Refunded'],
    ['failed', 'danger', 'Refund failed'],
  ] as const)('%s → %s "%s"', (status, tone, label) => {
    const { container } = render(<RefundStatus status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute('data-tone', tone);
  });
});
