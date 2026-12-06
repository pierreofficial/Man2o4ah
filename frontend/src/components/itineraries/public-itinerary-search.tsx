'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SelectField, type SelectOption } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import {
  exploreHref,
  parseDayRange,
  type ExploreQuery,
} from './public-itineraries';
import styles from './public-itinerary-search.module.css';

export type PublicItinerarySearchProps = {
  initialQuery: ExploreQuery;
  daysError: string | null;
  /** Country options (`_id` is the ISO 3166-1 alpha-2 code). */
  countries: SelectOption[];
  /** City options, ideally scoped to the selected country. */
  cities: SelectOption[];
};

/**
 * Keyword / country / city / trip-length filters for `/explore`. Applies at once
 * through the URL (`router.push`), which the server page reads back — DESIGN.md
 * section 11 and frontend.md section 4.
 */
export function PublicItinerarySearch({
  initialQuery,
  daysError,
  countries,
  cities,
}: PublicItinerarySearchProps) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery.q ?? '');
  const [country, setCountry] = useState(initialQuery.country ?? '');
  const [city, setCity] = useState(initialQuery.city ?? '');
  const [minDays, setMinDays] = useState(
    initialQuery.minDays !== undefined ? String(initialQuery.minDays) : '',
  );
  const [maxDays, setMaxDays] = useState(
    initialQuery.maxDays !== undefined ? String(initialQuery.maxDays) : '',
  );
  const [error, setError] = useState<string | null>(daysError);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const {
      minDays: min,
      maxDays: max,
      error: dayError,
    } = parseDayRange(minDays, maxDays);
    setError(dayError);
    if (dayError) return;
    router.push(
      exploreHref({
        q: q.trim() || undefined,
        country: country || undefined,
        city: city || undefined,
        minDays: min,
        maxDays: max,
        page: 1,
      }),
    );
  }

  return (
    <form
      className={styles.form}
      onSubmit={onSubmit}
      aria-label="Filter public itineraries"
    >
      <div className={styles.grid}>
        <TextField
          label="Keyword"
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
            setError(null);
          }}
          placeholder="Where to? A country or city…"
          iconStart={Search}
        />
        <SelectField
          label="Country"
          value={country}
          onChange={(event) => {
            setCountry(event.target.value);
            setError(null);
          }}
          options={[
            { value: '', label: 'Any country' },
            ...countries,
          ]}
        />
        <SelectField
          label="City"
          value={city}
          onChange={(event) => {
            setCity(event.target.value);
            setError(null);
          }}
          options={[{ value: '', label: 'Any city' }, ...cities]}
        />
        <TextField
          label="Min days"
          type="number"
          min={1}
          inputMode="numeric"
          value={minDays}
          onChange={(event) => {
            setMinDays(event.target.value);
            setError(null);
          }}
          placeholder="Any"
        />
        <TextField
          label="Max days"
          type="number"
          min={1}
          inputMode="numeric"
          value={maxDays}
          onChange={(event) => {
            setMaxDays(event.target.value);
            setError(null);
          }}
          placeholder="Any"
        />
      </div>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button type="submit" variant="primary">
          Search
        </Button>
      </div>
    </form>
  );
}
