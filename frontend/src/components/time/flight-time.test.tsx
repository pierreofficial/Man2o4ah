import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { FlightTime } from './flight-time';

const iso = '2027-01-12T07:40:00Z';

describe('FlightTime', () => {
  it("shows the time, date and offset of the airport's zone", async () => {
    const { container } = render(
      <FlightTime iso={iso} timeZone="Africa/Cairo" airportCode="CAI" />,
    );
    const time = container.querySelector('time')!;
    expect(time).toHaveAttribute('datetime', iso);
    expect(time.textContent).toBe('CAI 09:40 Jan 12 GMT+2');
    expect(screen.getByText('09:40')).toHaveClass('type-label', 'num');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('takes the date from the same zone', () => {
    const { container } = render(
      <FlightTime iso="2027-01-12T23:45:00Z" timeZone="Asia/Dubai" />,
    );
    expect(container.textContent).toBe('03:45 Jan 13 GMT+4');
  });

  it('can leave the date out', () => {
    const { container } = render(
      <FlightTime iso={iso} timeZone="Africa/Cairo" showDate={false} />,
    );
    expect(container.textContent).toBe('09:40 GMT+2');
  });

  it.each([
    [1, '+1', 'arrives the next day'],
    [2, '+2', '2 days later'],
    [-1, '−1', 'the previous day'],
    [-2, '−2', '2 days earlier'],
  ])('marks a day offset of %i', async (offset, marker, words) => {
    const { container } = render(
      <FlightTime iso={iso} timeZone="Asia/Dubai" dayOffset={offset} />,
    );
    expect(screen.getByText(marker)).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText(words)).toHaveClass('visually-hidden');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows no marker for a same-day time', () => {
    const { container } = render(
      <FlightTime iso={iso} timeZone="Africa/Cairo" dayOffset={0} />,
    );
    expect(container.textContent).toBe('09:40 Jan 12 GMT+2');
  });
});
