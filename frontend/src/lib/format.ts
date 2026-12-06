/**
 * Display formatting for money, calendar dates, instants and durations (`docs/DECISIONS.md` §24).
 * Pure functions: nothing here converts currencies, and no function uses the runtime's default
 * time zone, so the server and the browser render the same text.
 */

export const LOCALE = 'en';

/** The one zone for timestamps that don't belong to an airport (created at, audit, notification). */
export const APP_TIME_ZONE = 'Africa/Cairo';

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();

function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = JSON.stringify(options);
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(LOCALE, options);
    numberFormats.set(key, format);
  }
  return format;
}

function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(LOCALE, options);
    dateFormats.set(key, format);
  }
  return format;
}

function parseInstant(iso: string): Date {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid instant: ${iso}`);
  }
  return date;
}

function part(
  iso: string,
  options: Intl.DateTimeFormatOptions,
  type: Intl.DateTimeFormatPartTypes,
): string {
  const found = dateFormat(options)
    .formatToParts(parseInstant(iso))
    .find((p) => p.type === type);
  if (!found) throw new RangeError(`No ${type} for ${iso}`);
  return found.value;
}

/** Decimal digits of a currency's minor unit (USD 2, JPY 0, KWD 3). */
export function minorUnits(currency: string): number {
  const { maximumFractionDigits } = numberFormat({
    style: 'currency',
    currency,
  }).resolvedOptions();
  // Always set for the currency style; TypeScript types it as optional.
  return maximumFractionDigits!;
}

/** An amount as the API sends it (integer minor units) in the currency the API sent with it. */
export function formatMoney(
  amountMinor: number,
  currency: string,
  { display = 'symbol' }: { display?: 'symbol' | 'code' } = {},
): string {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError(`Not an amount in minor units: ${amountMinor}`);
  }
  return numberFormat({
    style: 'currency',
    currency,
    currencyDisplay: display === 'code' ? 'code' : 'narrowSymbol',
  }).format(amountMinor / 10 ** minorUnits(currency));
}

/** Decimal input in its own currency, converted exactly; rejects rounding and unsafe amounts. */
export function parseMoney(text: string, currency: string): number {
  const digits = minorUnits(currency);
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!match || (match[2]?.length ?? 0) > digits) {
    throw new RangeError(`Invalid amount for ${currency}: ${text}`);
  }
  const amount = BigInt(match[1] + (match[2] ?? '').padEnd(digits, '0'));
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`Amount exceeds the safe integer range: ${text}`);
  }
  return Number(amount);
}

/** Exact decimal text for a money input, without currency symbols or digit grouping. */
export function formatMoneyInput(
  amountMinor: number,
  currency: string,
): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
    throw new RangeError(
      `Not an editable amount in minor units: ${amountMinor}`,
    );
  }
  const digits = minorUnits(currency);
  const text = String(amountMinor).padStart(digits + 1, '0');
  return digits === 0
    ? text
    : `${text.slice(0, -digits)}.${text.slice(-digits)}`;
}

const DATE_STYLES = {
  short: { month: 'short', day: 'numeric' },
  medium: { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' },
  long: { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

/** A calendar date (`YYYY-MM-DD`), formatted in UTC so no zone can move it to another day. */
export function formatDate(
  dateOnly: string,
  style: keyof typeof DATE_STYLES = 'medium',
): string {
  const date = new Date(`${dateOnly}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== dateOnly
  ) {
    throw new RangeError(`Invalid calendar date: ${dateOnly}`);
  }
  return dateFormat({ ...DATE_STYLES[style], timeZone: 'UTC' }).format(date);
}

/** The 24-hour time of an instant in `timeZone`, e.g. `09:40`. */
export function formatTime(iso: string, timeZone: string): string {
  return dateFormat({
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(parseInstant(iso));
}

/** The zone's offset at that instant (`GMT+2`, `GMT`), so daylight saving time is right. */
export function zoneLabel(iso: string, timeZone: string): string {
  const name = part(
    iso,
    { timeZoneName: 'shortOffset', timeZone },
    'timeZoneName',
  );
  // ICU versions differ on a zero offset (`GMT` or `GMT+0`); server and browser must agree.
  return name === 'GMT+0' ? 'GMT' : name;
}

/** The calendar date (`YYYY-MM-DD`) of an instant in `timeZone`. */
export function localDate(iso: string, timeZone: string): string {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  };
  return (['year', 'month', 'day'] as const)
    .map((type) => part(iso, options, type))
    .join('-');
}

/**
 * A timestamp as date and 24-hour time. The zone is named by default: "Cairo time" for
 * `APP_TIME_ZONE`, the offset otherwise. Use `zone: 'none'` only where the page says the zone once.
 */
export function formatDateTime(
  iso: string,
  {
    timeZone = APP_TIME_ZONE,
    zone = 'label',
  }: { timeZone?: string; zone?: 'label' | 'none' } = {},
): string {
  const date = dateFormat({
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  }).format(parseInstant(iso));
  const text = `${date}, ${formatTime(iso, timeZone)}`;
  if (zone === 'none') return text;
  const name =
    timeZone === APP_TIME_ZONE ? 'Cairo time' : zoneLabel(iso, timeZone);
  return `${text} (${name})`;
}

/** Whole days from the departure's local date to the arrival's local date. */
export function dayOffset(
  depIso: string,
  depZone: string,
  arrIso: string,
  arrZone: string,
): number {
  return (
    (Date.parse(localDate(arrIso, arrZone)) -
      Date.parse(localDate(depIso, depZone))) /
    DAY_MS
  );
}

/** Whole minutes between two instants. Every duration on every page comes from this. */
export function minutesBetween(startIso: string, endIso: string): number {
  const elapsed =
    parseInstant(endIso).getTime() - parseInstant(startIso).getTime();
  if (elapsed < 0) {
    throw new RangeError(`${endIso} is before ${startIso}`);
  }
  return Math.floor(elapsed / MINUTE_MS);
}

function durationParts(minutes: number) {
  if (!Number.isSafeInteger(minutes) || minutes < 0) {
    throw new RangeError(`Not a duration in minutes: ${minutes}`);
  }
  const parts = [
    { value: Math.floor(minutes / 1440), short: 'd', word: 'day' },
    { value: Math.floor(minutes / 60) % 24, short: 'h', word: 'hour' },
    { value: minutes % 60, short: 'm', word: 'minute' },
  ];
  const nonZero = parts.filter((p) => p.value > 0);
  return nonZero.length > 0 ? nonZero : parts.slice(-1);
}

/** `3h 50m`, `45m`, `1d 1h 5m`. */
export function formatDuration(minutes: number): string {
  return durationParts(minutes)
    .map((p) => `${p.value}${p.short}`)
    .join(' ');
}

/** The same duration in words, for screen readers: `3 hours 50 minutes`. */
export function durationLabel(minutes: number): string {
  return durationParts(minutes)
    .map((p) => `${p.value} ${p.word}${p.value === 1 ? '' : 's'}`)
    .join(' ');
}
