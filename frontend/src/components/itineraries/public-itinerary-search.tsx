'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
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
  /** City options. */
  cities: SelectOption[];
  /** Results the current URL matches; shown on the mobile drawer action. */
  resultCount: number;
};

type FormState = {
  /** Canonical URL criteria this state was built from. */
  signature: string;
  q: string;
  country: string;
  city: string;
  minDays: string;
  maxDays: string;
  error: string | null;
};

function formStateFrom(
  initialQuery: ExploreQuery,
  daysError: string | null,
): FormState {
  return {
    signature: `${exploreHref(initialQuery)}|${daysError ?? ''}`,
    q: initialQuery.q ?? '',
    country: initialQuery.country ?? '',
    city: initialQuery.city ?? '',
    minDays:
      initialQuery.minDays !== undefined ? String(initialQuery.minDays) : '',
    maxDays:
      initialQuery.maxDays !== undefined ? String(initialQuery.maxDays) : '',
    error: daysError,
  };
}

/**
 * Keyword / country / city / trip-length filters for `/explore`. Applies at once
 * through the URL (`router.push`), which the server page reads back — DESIGN.md
 * section 11 and frontend.md section 4.
 *
 * Below 640px the same filters live in a drawer (the shared `Dialog`) with a
 * sticky "Show {resultCount} results" action, instead of a long filter page
 * above the results (DESIGN.md sections 10 and 11).
 *
 * The URL is the source of truth: when the server sends new criteria (back,
 * forward, "Clear filters"), the form state resets to them instead of staying
 * stale. React's documented "adjust state while rendering" pattern does this
 * without an effect.
 */
export function PublicItinerarySearch({
  initialQuery,
  daysError,
  countries,
  cities,
  resultCount,
}: PublicItinerarySearchProps) {
  const router = useRouter();
  const incoming = formStateFrom(initialQuery, daysError);
  const [state, setState] = useState<FormState>(incoming);
  const [drawerOpen, setDrawerOpen] = useState(false);
  if (state.signature !== incoming.signature) {
    setState(incoming);
  }

  const update = (patch: Partial<FormState>) =>
    setState((current) => ({ ...current, ...patch, error: null }));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const {
      minDays: min,
      maxDays: max,
      error: dayError,
    } = parseDayRange(state.minDays, state.maxDays);
    if (dayError) {
      setState((current) => ({ ...current, error: dayError }));
      return;
    }
    setDrawerOpen(false);
    router.push(
      exploreHref({
        q: state.q.trim() || undefined,
        country: state.country || undefined,
        city: state.city || undefined,
        minDays: min,
        maxDays: max,
        page: 1,
      }),
    );
  }

  const fields = (
    <>
      <TextField
        label="Keyword"
        value={state.q}
        onChange={(event) => update({ q: event.target.value })}
        placeholder="Where to? A country or city…"
        iconStart={Search}
      />
      <SelectField
        label="Country"
        value={state.country}
        onChange={(event) => update({ country: event.target.value })}
        options={[{ value: '', label: 'Any country' }, ...countries]}
      />
      <SelectField
        label="City"
        value={state.city}
        onChange={(event) => update({ city: event.target.value })}
        options={[{ value: '', label: 'Any city' }, ...cities]}
      />
      <TextField
        label="Min days"
        type="number"
        min={1}
        inputMode="numeric"
        value={state.minDays}
        onChange={(event) => update({ minDays: event.target.value })}
        placeholder="Any"
      />
      <TextField
        label="Max days"
        type="number"
        min={1}
        inputMode="numeric"
        value={state.maxDays}
        onChange={(event) => update({ maxDays: event.target.value })}
        placeholder="Any"
      />
    </>
  );

  const error = state.error ? (
    <p role="alert" className={styles.error}>
      {state.error}
    </p>
  ) : null;

  return (
    <>
      <div className={styles.mobileBar}>
        <Button
          variant="secondary"
          iconStart={SlidersHorizontal}
          aria-haspopup="dialog"
          onClick={() => setDrawerOpen(true)}
        >
          Filters
        </Button>
        {/* The drawer is closed, so keep its error visible next to the trigger. */}
        {drawerOpen ? null : error}
      </div>

      <form
        className={`${styles.form} ${styles.inline}`}
        onSubmit={onSubmit}
        aria-label="Filter public itineraries"
      >
        <div className={styles.grid}>{fields}</div>
        {error}
        <div className={styles.actions}>
          <Button type="submit" variant="primary">
            Search
          </Button>
        </div>
      </form>

      <Dialog
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Filters"
        closeLabel="Close filters"
        className={styles.drawer}
      >
        <form
          className={styles.drawerForm}
          onSubmit={onSubmit}
          aria-label="Filter public itineraries"
        >
          <div className={styles.drawerFields}>{fields}</div>
          {error}
          <div
            className={styles.drawerAction}
            data-testid="filter-drawer-action"
          >
            <Button type="submit" variant="primary" fullWidth>
              Show {resultCount} results
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
