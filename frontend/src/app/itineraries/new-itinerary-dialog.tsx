'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxRow } from '@/components/ui/checkbox-row';
import { Dialog } from '@/components/ui/dialog';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import type { Schemas } from '@/lib/api/types';
import { TITLE_MAX, TITLE_MIN } from './my-itineraries-query';
import styles from './my-itineraries.module.css';

export type CountryOption = { value: string; label: string };

export type NewItineraryDialogProps = {
  open: boolean;
  onClose: () => void;
  countries: CountryOption[];
};

type FieldErrors = {
  title?: string;
  countries?: string;
  startDate?: string;
};

/** Create dialog for ITN-01: title, at least one country and a start date. */
export function NewItineraryDialog({
  open,
  onClose,
  countries,
}: NewItineraryDialogProps) {
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [startDate, setStartDate] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function close() {
    if (saving) return;
    setTitle('');
    setSelected([]);
    setStartDate('');
    setErrors({});
    setFormError(null);
    onClose();
  }

  function toggleCountry(code: string, checked: boolean) {
    setSelected((current) =>
      checked ? [...current, code] : current.filter((item) => item !== code),
    );
    setErrors((current) => ({ ...current, countries: undefined }));
  }

  function validate(): boolean {
    const next: FieldErrors = {};
    const trimmed = title.trim();
    if (trimmed.length < TITLE_MIN) {
      next.title = 'Give your itinerary a title.';
    } else if (trimmed.length > TITLE_MAX) {
      next.title = `Use at most ${TITLE_MAX} characters.`;
    }
    if (selected.length === 0) {
      next.countries = 'Choose at least one country.';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      next.startDate = 'Choose a start date.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    if (!validate()) return;

    setSaving(true);
    try {
      const created = await apiFetch<Schemas['ItineraryDetailResponseDto']>(
        '/itineraries',
        {
          method: 'POST',
          json: {
            title: title.trim(),
            countryCodes: selected,
            startDate,
          },
        },
      );
      toast.success('Itinerary created.');
      onClose();
      router.push(`/itineraries/${created._id}`);
    } catch (error) {
      if (isApiError(error) && error.details.length > 0) {
        const next: FieldErrors = {};
        for (const detail of error.details) {
          if (detail.field === 'title') next.title = detail.message;
          else if (detail.field === 'countryCodes')
            next.countries = detail.message;
          else if (detail.field === 'startDate')
            next.startDate = detail.message;
        }
        setErrors(next);
      } else {
        setFormError(
          isApiError(error)
            ? error.message
            : 'Could not create this itinerary. Please try again.',
        );
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="New itinerary"
      dismissible={!saving}
    >
      <form className={styles.form} onSubmit={onSubmit} noValidate>
        <TextField
          label="Title"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setErrors((current) => ({ ...current, title: undefined }));
          }}
          error={errors.title}
          placeholder="Egypt in a week"
        />

        <fieldset className={styles.countries}>
          <legend className="type-label">Countries</legend>
          <div className={styles.countryGrid}>
            {countries.map((country) => (
              <CheckboxRow
                key={country.value}
                label={country.label}
                checked={selected.includes(country.value)}
                onChange={(event) =>
                  toggleCountry(country.value, event.target.checked)
                }
              />
            ))}
          </div>
          {errors.countries ? (
            <p role="alert" className={styles.fieldError}>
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

        {formError ? (
          <p role="alert" className={styles.fieldError}>
            {formError}
          </p>
        ) : null}

        <div className={styles.dialogActions}>
          <Button variant="secondary" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Create itinerary
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
