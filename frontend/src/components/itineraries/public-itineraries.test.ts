import { describe, expect, it } from 'vitest';
import {
  DAY_RANGE_ERROR,
  DAY_RANGE_INVALID_ERROR,
  exploreHref,
  formatDayCount,
  parseDayRange,
  parseExploreParams,
} from './public-itineraries';

describe('parseExploreParams', () => {
  it('defaults to an empty first page', () => {
    expect(parseExploreParams({})).toEqual({
      query: { page: 1 },
      daysError: null,
    });
  });

  it('reads every criterion from the URL', () => {
    expect(
      parseExploreParams({
        q: '  nile ',
        country: 'eg',
        city: 'cairo',
        minDays: '2',
        maxDays: '7',
        page: '3',
      }),
    ).toEqual({
      query: {
        q: 'nile',
        country: 'EG',
        city: 'cairo',
        minDays: 2,
        maxDays: 7,
        page: 3,
      },
      daysError: null,
    });
  });

  it('ignores empty and malformed values', () => {
    expect(
      parseExploreParams({
        q: '',
        country: '',
        city: '',
        minDays: '',
        maxDays: '',
        page: '0',
      }),
    ).toEqual({ query: { page: 1 }, daysError: null });
  });

  it('reports minDays greater than maxDays', () => {
    const { query, daysError } = parseExploreParams({
      minDays: '9',
      maxDays: '3',
    });
    expect(query.minDays).toBe(9);
    expect(query.maxDays).toBe(3);
    expect(daysError).toBe(DAY_RANGE_ERROR);
  });

  it('rejects non-positive or non-integer lengths', () => {
    expect(parseDayRange('0', '5').error).toBe(DAY_RANGE_INVALID_ERROR);
    expect(parseDayRange('1.5', '5').error).toBe(DAY_RANGE_INVALID_ERROR);
    expect(parseDayRange('1', 'abc').error).toBe(DAY_RANGE_INVALID_ERROR);
  });

  it('accepts a minimum only', () => {
    expect(parseDayRange('3', undefined)).toEqual({
      minDays: 3,
      maxDays: undefined,
      error: null,
    });
    expect(parseDayRange('3', '')).toEqual({
      minDays: 3,
      maxDays: undefined,
      error: null,
    });
  });

  it('accepts a maximum only', () => {
    expect(parseDayRange(undefined, '7')).toEqual({
      minDays: undefined,
      maxDays: 7,
      error: null,
    });
  });

  it('reads a one-sided range from the URL', () => {
    expect(parseExploreParams({ minDays: '3' })).toEqual({
      query: { minDays: 3, page: 1 },
      daysError: null,
    });
    expect(parseExploreParams({ maxDays: '7' })).toEqual({
      query: { maxDays: 7, page: 1 },
      daysError: null,
    });
  });

  it('accepts equal bounds', () => {
    expect(parseDayRange('3', '3')).toEqual({
      minDays: 3,
      maxDays: 3,
      error: null,
    });
  });
});

describe('exploreHref', () => {
  it('builds the bare path when nothing is active', () => {
    expect(exploreHref()).toBe('/explore');
    expect(exploreHref({ page: 1 })).toBe('/explore');
  });

  it('keeps every active criterion and omits the first page', () => {
    expect(
      exploreHref({
        q: 'nile',
        country: 'EG',
        city: 'cairo',
        minDays: 2,
        maxDays: 7,
        page: 2,
      }),
    ).toBe('/explore?q=nile&country=EG&city=cairo&minDays=2&maxDays=7&page=2');
  });
});

describe('formatDayCount', () => {
  it('uses the singular for one day', () => {
    expect(formatDayCount(1)).toBe('1 day');
  });

  it('uses the plural otherwise', () => {
    expect(formatDayCount(0)).toBe('0 days');
    expect(formatDayCount(2)).toBe('2 days');
    expect(formatDayCount(14)).toBe('14 days');
  });
});
