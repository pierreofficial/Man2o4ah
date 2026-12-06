'use client';

import { Download, Eye, EyeOff, Save, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxRow } from '@/components/ui/checkbox-row';
import { TextField } from '@/components/ui/text-field';
import type { Schemas } from '@/lib/api/types';
import styles from './planner.module.css';

export type CountryOption = { value: string; label: string };

export type PlannerHeaderProps = {
  itinerary: Schemas['ItineraryDetailResponseDto'];
  countries: CountryOption[];
  /** PATCH the itinerary; the parent refreshes and toasts on failure. */
  onPatch: (patch: Schemas['UpdateItineraryDto']) => Promise<void>;
  onDeleteRequest: () => void;
};

type FieldErrors = {
  title?: string;
  countries?: string;
  startDate?: string;
};

/** Editable title/countries/start date plus visibility, PDF and delete actions. */
export function PlannerHeader({
  itinerary,
  countries,
  onPatch,
  onDeleteRequest,
}: PlannerHeaderProps) {
  const signature = `${itinerary.title}|${itinerary.countryCodes.join(',')}|${itinerary.startDate}`;
  const [source, setSource] = useState(signature);
  const [title, setTitle] = useState(itinerary.title);
  const [selected, setSelected] = useState<string[]>(itinerary.countryCodes);
  const [startDate, setStartDate] = useState(itinerary.startDate);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  // The server is the source of truth after every refresh.
  if (source !== signature) {
    setSource(signature);
    setTitle(itinerary.title);
    setSelected(itinerary.countryCodes);
    setStartDate(itinerary.startDate);
    setStatus('idle');
  }

  const isPublic = itinerary.visibility === 'public';

  async function onSave(event: FormEvent) {
    event.preventDefault();
    const next: FieldErrors = {};
    const trimmed = title.trim();
    if (!trimmed) next.title = 'Give your itinerary a title.';
    else if (trimmed.length > 100) next.title = 'Use at most 100 characters.';
    if (selected.length === 0) next.countries = 'Choose at least one country.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      next.startDate = 'Choose a start date.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setStatus('saving');
    try {
      await onPatch({
        title: trimmed,
        countryCodes: selected,
        startDate,
      });
      setStatus('saved');
    } catch {
      setStatus('idle');
    }
  }

  async function toggleVisibility() {
    try {
      await onPatch({ visibility: isPublic ? 'private' : 'public' });
    } catch {
      // The parent shows the error toast.
    }
  }

  return (
    <header className={styles.header}>
      <h1 className="type-page-title">{itinerary.title}</h1>
      <form className={styles.metaForm} onSubmit={onSave} noValidate>
        <div className={styles.titleRow}>
          <div className={styles.titleInput}>
            <TextField
              label="Title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setErrors((current) => ({ ...current, title: undefined }));
              }}
              error={errors.title}
            />
          </div>
          <p className={`${styles.saveState} type-caption`} role="status">
            {status === 'saving'
              ? 'Saving...'
              : status === 'saved'
                ? 'Saved'
                : ''}
          </p>
        </div>

        <div className={styles.metaGrid}>
          <fieldset className={styles.countryField}>
            <legend className="type-label">Countries</legend>
            <div className={styles.countryGrid}>
              {countries.map((country) => (
                <CheckboxRow
                  key={country.value}
                  label={country.label}
                  checked={selected.includes(country.value)}
                  onChange={(event) => {
                    setSelected((current) =>
                      event.target.checked
                        ? [...current, country.value]
                        : current.filter((code) => code !== country.value),
                    );
                    setErrors((current) => ({
                      ...current,
                      countries: undefined,
                    }));
                  }}
                />
              ))}
            </div>
            {errors.countries ? (
              <p role="alert" className={styles.errorText}>
                {errors.countries}
              </p>
            ) : null}
          </fieldset>

          <TextField
            label="Start date"
            type="date"
            value={startDate}
            onChange={(event) => {
              setStartDate(event.target.value);
              setErrors((current) => ({ ...current, startDate: undefined }));
            }}
            error={errors.startDate}
          />
        </div>

        <div className={styles.detailsActions}>
          <Button
            type="submit"
            variant="secondary"
            iconStart={Save}
            loading={status === 'saving'}
          >
            Save details
          </Button>
        </div>
      </form>

      <div className={styles.headerActions}>
        <Button
          variant="secondary"
          iconStart={isPublic ? EyeOff : Eye}
          onClick={toggleVisibility}
        >
          {isPublic ? 'Make private' : 'Make public'}
        </Button>
        {isPublic ? (
          <Button
            variant="secondary"
            href={`/explore/${itinerary._id}`}
            prefetch={false}
          >
            View public page
          </Button>
        ) : null}
        <a
          className={styles.pdfLink}
          href={`/api/itineraries/${itinerary._id}/pdf`}
          download
        >
          <Download size={16} aria-hidden="true" />
          Export PDF
        </a>
        <Button variant="danger" iconStart={Trash2} onClick={onDeleteRequest}>
          Delete itinerary
        </Button>
      </div>
    </header>
  );
}
