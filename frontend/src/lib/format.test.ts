// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  APP_TIME_ZONE,
  LOCALE,
  dayOffset,
  durationLabel,
  formatDate,
  formatDateTime,
  formatDuration,
  formatMoney,
  formatMoneyInput,
  formatTime,
  localDate,
  minorUnits,
  parseMoney,
  minutesBetween,
  zoneLabel,
} from './format';

/** `Intl` separates a currency code from the number with a no-break space. */
const NBSP = ' ';

describe('formatMoneyInput', () => {
  it.each([
    [1250, 'USD', '12.50'],
    [29, 'USD', '0.29'],
    [5000, 'JPY', '5000'],
    [1234, 'KWD', '1.234'],
    [0, 'USD', '0.00'],
    [Number.MAX_SAFE_INTEGER, 'USD', '90071992547409.91'],
  ])('formats %i %s as exact editable decimals', (amount, currency, text) => {
    expect(formatMoneyInput(amount, currency)).toBe(text);
    expect(parseMoney(text, currency)).toBe(amount);
  });
  it.each([-1, 1.5, Infinity])(
    'rejects an invalid editable amount %s',
    (amount) => {
      expect(() => formatMoneyInput(amount, 'USD')).toThrow(RangeError);
    },
  );
});

/** Cairo 21:30 on 12 Jan → Dubai 03:45 on 13 Jan. */
const OVERNIGHT = {
  departure: '2027-01-12T19:30:00Z',
  arrival: '2027-01-12T23:45:00Z',
};

/** The currency table of the backend's reference-data seed, read as text. */
function seededCurrencies(): [code: string, digits: number][] {
  const seed = readFileSync(
    fileURLToPath(
      new URL(
        '../../../backend/src/modules/reference-data/seed/reference-data-seed.service.ts',
        import.meta.url,
      ),
    ),
    'utf8',
  );
  return [
    ...seed.matchAll(
      /\b([A-Z]{3}):\s*\{\s*name:\s*'[^']*',\s*minorUnits:\s*(\d+)\s*\}/g,
    ),
  ].map(([, code, digits]) => [code, Number(digits)]);
}

it('formats in English, with Cairo as the zone for app timestamps', () => {
  expect(LOCALE).toBe('en');
  expect(APP_TIME_ZONE).toBe('Africa/Cairo');
});

describe('minorUnits', () => {
  it.each([
    ['USD', 2],
    ['JPY', 0],
    ['KWD', 3],
    ['EGP', 2],
  ])('%s has %i digits', (currency, digits) => {
    expect(minorUnits(currency)).toBe(digits);
  });

  it.each(['', 'US', 'DOLLARS'])('rejects the code "%s"', (code) => {
    expect(() => minorUnits(code)).toThrow(RangeError);
  });
});

describe('currency parity with the backend seed', () => {
  const seeded = seededCurrencies();

  it('reads every seeded currency', () => {
    expect(seeded.map(([code]) => code).sort()).toEqual([
      'AED',
      'EGP',
      'EUR',
      'GBP',
      'JPY',
      'SAR',
      'USD',
    ]);
  });

  it.each(seeded)('%s uses the seeded %i minor-unit digits', (code, digits) => {
    expect(minorUnits(code)).toBe(digits);
  });
});

describe('formatMoney', () => {
  it.each([
    [0, 'USD', '$0.00'],
    [118000, 'USD', '$1,180.00'],
    [-1500, 'USD', '-$15.00'],
    [5, 'USD', '$0.05'],
    [5000, 'JPY', '¥5,000'],
    [1234567, 'KWD', `KWD${NBSP}1,234.567`],
  ])('formats %i minor units of %s', (amount, currency, text) => {
    expect(formatMoney(amount, currency)).toBe(text);
  });

  describe('parseMoney', () => {
    it.each([
      ['12.50', 'USD', 1250],
      ['0.29', 'USD', 29],
      ['5000', 'JPY', 5000],
      ['1.234', 'KWD', 1234],
      [' 12.5 ', 'USD', 1250],
    ])(
      'parses %s %s without floating-point rounding',
      (text, currency, amount) => {
        expect(parseMoney(text, currency)).toBe(amount);
      },
    );

    it.each(['', '-1', '1e2', '1,000', '0.001', '9007199254740992'])(
      'rejects malformed, excessive precision or unsafe input %j',
      (text) => {
        expect(() => parseMoney(text, 'USD')).toThrow(RangeError);
      },
    );
  });

  it('shows the currency code on request', () => {
    expect(formatMoney(118000, 'USD', { display: 'code' })).toBe(
      `USD${NBSP}1,180.00`,
    );
  });

  it.each([10.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])(
    'rejects the amount %s',
    (amount) => {
      expect(() => formatMoney(amount, 'USD')).toThrow(RangeError);
    },
  );

  it('rejects an invalid currency code', () => {
    expect(() => formatMoney(100, 'US')).toThrow(RangeError);
  });
});

describe('formatDate', () => {
  it('formats the three styles of a calendar date', () => {
    expect(formatDate('2027-01-12', 'short')).toBe('Jan 12');
    expect(formatDate('2027-01-12')).toBe('Tue, Jan 12, 2027');
    expect(formatDate('2027-01-12', 'medium')).toBe('Tue, Jan 12, 2027');
    expect(formatDate('2027-01-12', 'long')).toBe('Tuesday, January 12, 2027');
  });

  it('accepts a leap day', () => {
    expect(formatDate('2028-02-29', 'short')).toBe('Feb 29');
  });

  it.each([
    '2027-02-30',
    '2027-02-29',
    '2027-13-01',
    '2027-1-2',
    '2027-01-12T00:00:00Z',
    'abc',
    '',
  ])('rejects "%s"', (value) => {
    expect(() => formatDate(value)).toThrow(RangeError);
  });
});

describe('times in a zone', () => {
  const instant = '2027-01-12T07:40:00Z';

  it('shows one instant in each airport zone, 24-hour', () => {
    expect(formatTime(instant, 'Africa/Cairo')).toBe('09:40');
    expect(zoneLabel(instant, 'Africa/Cairo')).toBe('GMT+2');
    expect(formatTime(instant, 'Asia/Dubai')).toBe('11:40');
    expect(zoneLabel(instant, 'Asia/Dubai')).toBe('GMT+4');
  });

  it('writes midnight as 00 and the afternoon past 12', () => {
    expect(formatTime('2027-01-12T22:05:00Z', 'Africa/Cairo')).toBe('00:05');
    expect(formatTime('2027-01-12T11:10:00Z', 'Asia/Dubai')).toBe('15:10');
  });

  it('follows daylight saving time', () => {
    const before = '2027-03-28T00:30:00Z';
    const after = '2027-03-28T01:30:00Z';
    expect(formatTime(before, 'Europe/London')).toBe('00:30');
    expect(zoneLabel(before, 'Europe/London')).toBe('GMT');
    expect(formatTime(after, 'Europe/London')).toBe('02:30');
    expect(zoneLabel(after, 'Europe/London')).toBe('GMT+1');
  });

  it('gives the calendar date of the instant in that zone', () => {
    expect(localDate('2027-01-12T23:45:00Z', 'Asia/Dubai')).toBe('2027-01-13');
    expect(localDate('2027-01-12T23:45:00Z', 'Europe/London')).toBe(
      '2027-01-12',
    );
    expect(localDate('2027-01-01T00:30:00Z', 'America/Los_Angeles')).toBe(
      '2026-12-31',
    );
  });

  it('rejects a value that is not an instant', () => {
    expect(() => formatTime('abc', 'Africa/Cairo')).toThrow(RangeError);
  });
});

describe('dayOffset', () => {
  it('is 1 for an overnight arrival', () => {
    expect(
      dayOffset(
        OVERNIGHT.departure,
        'Africa/Cairo',
        OVERNIGHT.arrival,
        'Asia/Dubai',
      ),
    ).toBe(1);
  });

  it('is 0 for a same-day arrival', () => {
    expect(
      dayOffset(
        '2027-01-12T07:40:00Z',
        'Africa/Cairo',
        '2027-01-12T11:10:00Z',
        'Asia/Dubai',
      ),
    ).toBe(0);
  });

  it('is -1 across the date line', () => {
    // Auckland 13 Jan 09:00 → Honolulu 12 Jan 19:00.
    expect(
      dayOffset(
        '2027-01-12T20:00:00Z',
        'Pacific/Auckland',
        '2027-01-13T05:00:00Z',
        'Pacific/Honolulu',
      ),
    ).toBe(-1);
  });
});

describe('formatDateTime', () => {
  const instant = '2027-01-12T07:40:00Z';

  it('defaults to Cairo and says so', () => {
    expect(formatDateTime(instant)).toBe('Jan 12, 2027, 09:40 (Cairo time)');
  });

  it('labels another zone with its offset', () => {
    expect(formatDateTime(instant, { timeZone: 'Asia/Dubai' })).toBe(
      'Jan 12, 2027, 11:40 (GMT+4)',
    );
  });

  it('can leave the zone out', () => {
    expect(formatDateTime(instant, { zone: 'none' })).toBe(
      'Jan 12, 2027, 09:40',
    );
  });

  it('takes the date from the same zone as the time', () => {
    expect(formatDateTime('2027-01-12T23:30:00Z')).toBe(
      'Jan 13, 2027, 01:30 (Cairo time)',
    );
  });
});

describe('minutesBetween', () => {
  it('counts the instants, not the local clocks', () => {
    expect(minutesBetween(OVERNIGHT.departure, OVERNIGHT.arrival)).toBe(255);
  });

  it('counts whole minutes', () => {
    expect(
      minutesBetween('2027-01-12T10:00:00Z', '2027-01-12T10:01:59.999Z'),
    ).toBe(1);
    expect(minutesBetween('2027-01-12T10:00:00Z', '2027-01-12T10:00:00Z')).toBe(
      0,
    );
  });

  it('rejects a reversed pair', () => {
    expect(() =>
      minutesBetween(OVERNIGHT.arrival, OVERNIGHT.departure),
    ).toThrow(RangeError);
  });

  it('rejects a value that is not an instant', () => {
    expect(() => minutesBetween('abc', OVERNIGHT.arrival)).toThrow(RangeError);
    expect(() => minutesBetween(OVERNIGHT.departure, '')).toThrow(RangeError);
  });
});

describe('durations', () => {
  it.each([
    [0, '0m', '0 minutes'],
    [1, '1m', '1 minute'],
    [45, '45m', '45 minutes'],
    [60, '1h', '1 hour'],
    [120, '2h', '2 hours'],
    [230, '3h 50m', '3 hours 50 minutes'],
    [1440, '1d', '1 day'],
    [1505, '1d 1h 5m', '1 day 1 hour 5 minutes'],
  ])('writes %i minutes', (minutes, short, spoken) => {
    expect(formatDuration(minutes)).toBe(short);
    expect(durationLabel(minutes)).toBe(spoken);
  });

  it.each([-1, 1.5, Number.NaN])('rejects %s', (minutes) => {
    expect(() => formatDuration(minutes)).toThrow(RangeError);
    expect(() => durationLabel(minutes)).toThrow(RangeError);
  });
});
