'use client';

import { Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ImageUploader } from '@/components/images/image-uploader';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextArea } from '@/components/ui/text-area';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import { uploadFile } from '@/lib/api/upload';
import type { Schemas } from '@/lib/api/types';
import { formatMoney } from '@/lib/format';
import { IMAGE_RULES } from '@/lib/images';
import {
  fromMinorUnits,
  toMinorUnits,
  type PlannerDay,
  type PlannerTransport,
} from './planner';
import styles from './planner.module.css';

type Activity = Schemas['ActivityResponseDto'];
type BudgetEntry = Schemas['BudgetEntryResponseDto'];
type CityOption = { value: string; label: string };

const BUDGET_CATEGORIES = [
  { value: 'food', label: 'Food' },
  { value: 'accommodation', label: 'Accommodation' },
  { value: 'in_city_transport', label: 'In-city transport' },
  { value: 'activities', label: 'Activities' },
] as const;

const TRANSPORT_MODES = [
  { value: 'flight', label: 'Flight' },
  { value: 'train', label: 'Train' },
  { value: 'bus', label: 'Bus' },
  { value: 'car', label: 'Car' },
  { value: 'ferry', label: 'Ferry' },
  { value: 'other', label: 'Other' },
] as const;

function errorMessage(error: unknown): string {
  return isApiError(error)
    ? error.message
    : 'Something went wrong. Please try again.';
}

const MAX_DAYS = 60;

export type DayPanelProps = {
  itineraryId: string;
  day: PlannerDay;
  transport: PlannerTransport[];
  cities: CityOption[];
  canDelete: boolean;
  onChanged: () => void;
  onDeleteDay: () => void;
};

/** Editor for one selected day: stay, activities with images, budgets and transport. */
export function DayPanel({
  itineraryId,
  day,
  transport,
  cities,
  canDelete,
  onChanged,
  onDeleteDay,
}: DayPanelProps) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function run(
    key: string,
    action: () => Promise<unknown>,
    message: string,
  ): Promise<boolean> {
    if (busy) return false;
    setBusy(key);
    try {
      await action();
      toast.success(message);
      onChanged();
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="day-panel-heading">
      <div className={styles.panelHead}>
        <h2 id="day-panel-heading" className="type-section-title">
          Day {day.dayNumber}
        </h2>
        {canDelete ? (
          <Button
            variant="secondary"
            size="compact"
            iconStart={Trash2}
            onClick={onDeleteDay}
          >
            Delete day
          </Button>
        ) : null}
      </div>

      <DayDetailsForm
        day={day}
        cities={cities}
        pending={busy === 'day'}
        onSubmit={(patch) =>
          run(
            'day',
            () =>
              apiFetch(`/itineraries/${itineraryId}/days/${day._id}`, {
                method: 'PATCH',
                json: patch,
              }),
            'Day saved.',
          )
        }
      />

      <section aria-labelledby="activities-heading">
        <h3 id="activities-heading" className="type-box-title">
          Activities
        </h3>
        {day.activities.length === 0 ? (
          <p className={styles.empty}>No activities yet.</p>
        ) : (
          <ul className={styles.activityList}>
            {day.activities.map((activity) => (
              <ActivityItem
                key={activity._id}
                activity={activity}
                busy={busy}
                onUpdate={(patch) =>
                  run(
                    `activity-${activity._id}`,
                    () =>
                      apiFetch(`/activities/${activity._id}`, {
                        method: 'PATCH',
                        json: patch,
                      }),
                    'Activity saved.',
                  )
                }
                onDelete={() =>
                  run(
                    `activity-${activity._id}`,
                    () =>
                      apiFetch(`/activities/${activity._id}`, {
                        method: 'DELETE',
                      }),
                    'Activity deleted.',
                  )
                }
                onImagesChanged={onChanged}
              />
            ))}
          </ul>
        )}
        <AddActivityForm
          pending={busy === 'activity-new'}
          onSubmit={(data) =>
            run(
              'activity-new',
              () =>
                apiFetch(
                  `/itineraries/${itineraryId}/days/${day._id}/activities`,
                  { method: 'POST', json: data },
                ),
              'Activity added.',
            )
          }
        />
      </section>

      <section aria-labelledby="budgets-heading">
        <h3 id="budgets-heading" className="type-box-title">
          Budget entries
        </h3>
        {day.budgetEntries.length === 0 ? (
          <p className={styles.empty}>No budget entries yet.</p>
        ) : (
          <ul className={styles.budgetList}>
            {day.budgetEntries.map((entry) => (
              <BudgetItem
                key={entry._id}
                entry={entry}
                busy={busy}
                onUpdate={(patch) =>
                  run(
                    `budget-${entry._id}`,
                    () =>
                      apiFetch(`/budgets/${entry._id}`, {
                        method: 'PATCH',
                        json: patch,
                      }),
                    'Budget entry saved.',
                  )
                }
                onDelete={() =>
                  run(
                    `budget-${entry._id}`,
                    () =>
                      apiFetch(`/budgets/${entry._id}`, { method: 'DELETE' }),
                    'Budget entry deleted.',
                  )
                }
              />
            ))}
          </ul>
        )}
        <AddBudgetForm
          pending={busy === 'budget-new'}
          onSubmit={(data) =>
            run(
              'budget-new',
              () =>
                apiFetch(
                  `/itineraries/${itineraryId}/days/${day._id}/budgets`,
                  {
                    method: 'POST',
                    json: data,
                  },
                ),
              'Budget entry added.',
            )
          }
        />
      </section>

      <section aria-labelledby="transport-heading">
        <h3 id="transport-heading" className="type-box-title">
          Transport
        </h3>
        {transport.length === 0 ? (
          <p className={styles.empty}>No transport costs yet.</p>
        ) : (
          <ul className={styles.transportList}>
            {transport.map((cost) => (
              <TransportItem
                key={cost._id}
                cost={cost}
                cities={cities}
                busy={busy}
                onUpdate={(patch) =>
                  run(
                    `transport-${cost._id}`,
                    () =>
                      apiFetch(`/transport-costs/${cost._id}`, {
                        method: 'PATCH',
                        json: patch,
                      }),
                    'Transport cost saved.',
                  )
                }
                onDelete={() =>
                  run(
                    `transport-${cost._id}`,
                    () =>
                      apiFetch(`/transport-costs/${cost._id}`, {
                        method: 'DELETE',
                      }),
                    'Transport cost deleted.',
                  )
                }
              />
            ))}
          </ul>
        )}
        <AddTransportForm
          cities={cities}
          pending={busy === 'transport-new'}
          onSubmit={(data) =>
            run(
              'transport-new',
              () =>
                apiFetch(`/itineraries/${itineraryId}/transport-costs`, {
                  method: 'POST',
                  json: { ...data, dayId: day._id },
                }),
              'Transport cost added.',
            )
          }
        />
      </section>
      <p className={`${styles.note} type-caption`}>
        An itinerary can have at most {MAX_DAYS} days.
      </p>
    </section>
  );
}

function DayDetailsForm({
  day,
  cities,
  pending,
  onSubmit,
}: {
  day: PlannerDay;
  cities: CityOption[];
  pending: boolean;
  onSubmit: (patch: Schemas['UpdateDayDto']) => Promise<boolean>;
}) {
  const signature = `${day._id}|${day.cityId}|${day.notes ?? ''}`;
  const [source, setSource] = useState(signature);
  const [cityId, setCityId] = useState(day.cityId);
  const [notes, setNotes] = useState(day.notes ?? '');

  if (source !== signature) {
    setSource(signature);
    setCityId(day.cityId);
    setNotes(day.notes ?? '');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    await onSubmit({ cityId, notes });
  }

  return (
    <form className={styles.panelForm} onSubmit={submit}>
      <SelectField
        label="City"
        value={cityId}
        onChange={(event) => setCityId(event.target.value)}
        options={cities}
      />
      <TextArea
        label="Notes"
        rows={2}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
      />
      <div className={styles.inlineActions}>
        <Button
          type="submit"
          variant="secondary"
          iconStart={Save}
          loading={pending}
        >
          Save day
        </Button>
      </div>
    </form>
  );
}

function ActivityItem({
  activity,
  busy,
  onUpdate,
  onDelete,
  onImagesChanged,
}: {
  activity: Activity;
  busy: string | null;
  onUpdate: (patch: Schemas['UpdateActivityDto']) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  onImagesChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <li className={styles.activityItem}>
      <div className={styles.activityHead}>
        <p className={styles.activityName}>{activity.name}</p>
        <p className={`${styles.activityMeta} type-caption`}>
          {[
            activity.time,
            activity.cost
              ? formatMoney(activity.cost.amountMinor, activity.cost.currency)
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      {activity.description ? (
        <p className={styles.activityText}>{activity.description}</p>
      ) : null}
      <div className={styles.rowActions}>
        <Button
          variant="secondary"
          size="compact"
          iconStart={editing ? X : Pencil}
          onClick={() => setEditing((value) => !value)}
        >
          {editing ? 'Close' : 'Edit'}
        </Button>
        <Button
          variant="secondary"
          size="compact"
          iconStart={Trash2}
          loading={busy === `activity-${activity._id}`}
          onClick={onDelete}
        >
          Delete
        </Button>
      </div>
      {editing ? (
        <ActivityFields
          activity={activity}
          pending={busy === `activity-${activity._id}`}
          submitLabel="Save activity"
          onSubmit={async (data) => {
            const ok = await onUpdate(data);
            if (ok) setEditing(false);
            return ok;
          }}
          onCancel={() => setEditing(false)}
        />
      ) : null}
      <div className={styles.imageBlock}>
        <ImageUploader
          label={`${activity.name} images`}
          max={IMAGE_RULES.maxPerItem}
          images={activity.images.map((image) => ({
            id: image._id,
            url: image.url,
            alt: `${activity.name} image`,
          }))}
          upload={async (file, onProgress) => {
            await uploadFile(`/activities/${activity._id}/images`, file, {
              onProgress,
            });
            onImagesChanged();
          }}
          remove={async (imageId) => {
            await apiFetch(`/activities/${activity._id}/images/${imageId}`, {
              method: 'DELETE',
            });
            onImagesChanged();
          }}
        />
      </div>
    </li>
  );
}

function ActivityFields({
  activity,
  pending,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  activity?: Activity;
  pending: boolean;
  submitLabel: string;
  onSubmit: (data: Schemas['AddActivityDto']) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(activity?.name ?? '');
  const [time, setTime] = useState(activity?.time ?? '');
  const [description, setDescription] = useState(activity?.description ?? '');
  const [amount, setAmount] = useState(
    activity?.cost
      ? fromMinorUnits(activity.cost.amountMinor, activity.cost.currency)
      : '',
  );
  const [currency, setCurrency] = useState(activity?.cost?.currency ?? 'USD');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Give the activity a name.');
      return;
    }
    let cost: { amountMinor: number; currency: string } | undefined;
    if (amount.trim()) {
      const amountMinor = toMinorUnits(amount, currency);
      if (amountMinor === null) {
        setError('Enter a valid amount.');
        return;
      }
      cost = { amountMinor, currency: currency.toUpperCase() };
    }
    setError(null);
    const ok = await onSubmit({
      name: trimmed,
      time: time || undefined,
      description: description.trim() || undefined,
      cost,
    });
    if (ok && !activity) {
      setName('');
      setTime('');
      setDescription('');
      setAmount('');
    }
  }

  return (
    <form className={styles.inlineForm} onSubmit={submit} noValidate>
      <div className={styles.inlineGrid}>
        <TextField
          label="Activity name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={error ?? undefined}
        />
        <TextField
          label="Time"
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
        />
        <TextField
          label="Amount"
          type="number"
          min={0}
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        <TextField
          label="Currency"
          value={currency}
          maxLength={3}
          onChange={(event) => setCurrency(event.target.value.toUpperCase())}
        />
      </div>
      <TextArea
        label="Description"
        rows={2}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <div className={styles.inlineActions}>
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" variant="primary" loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function AddActivityForm({
  pending,
  onSubmit,
}: {
  pending: boolean;
  onSubmit: (data: Schemas['AddActivityDto']) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button
        variant="secondary"
        size="compact"
        iconStart={Plus}
        onClick={() => setOpen(true)}
      >
        Add activity
      </Button>
    );
  }
  return (
    <ActivityFields
      pending={pending}
      submitLabel="Add activity"
      onSubmit={async (data) => {
        const ok = await onSubmit(data);
        if (ok) setOpen(false);
        return ok;
      }}
      onCancel={() => setOpen(false)}
    />
  );
}

function BudgetItem({
  entry,
  busy,
  onUpdate,
  onDelete,
}: {
  entry: BudgetEntry;
  busy: string | null;
  onUpdate: (patch: Schemas['UpdateBudgetEntryDto']) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <li className={styles.budgetItem}>
      <div className={styles.budgetRow}>
        <span>
          {BUDGET_CATEGORIES.find((item) => item.value === entry.category)
            ?.label ?? entry.category}
          {entry.note ? ` · ${entry.note}` : ''}
        </span>
        <strong>{formatMoney(entry.amountMinor, entry.currency)}</strong>
      </div>
      <div className={styles.rowActions}>
        <Button
          variant="secondary"
          size="compact"
          iconStart={editing ? X : Pencil}
          onClick={() => setEditing((value) => !value)}
        >
          {editing ? 'Close' : 'Edit'}
        </Button>
        <Button
          variant="secondary"
          size="compact"
          iconStart={Trash2}
          loading={busy === `budget-${entry._id}`}
          onClick={onDelete}
        >
          Delete
        </Button>
      </div>
      {editing ? (
        <BudgetFields
          entry={entry}
          pending={busy === `budget-${entry._id}`}
          submitLabel="Save budget entry"
          onSubmit={async (data) => {
            const ok = await onUpdate(data);
            if (ok) setEditing(false);
            return ok;
          }}
          onCancel={() => setEditing(false)}
        />
      ) : null}
    </li>
  );
}

function BudgetFields({
  entry,
  pending,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  entry?: BudgetEntry;
  pending: boolean;
  submitLabel: string;
  onSubmit: (
    data: Schemas['CreateBudgetEntryDto'] | Schemas['UpdateBudgetEntryDto'],
  ) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [category, setCategory] = useState(entry?.category ?? 'food');
  const [amount, setAmount] = useState(
    entry ? fromMinorUnits(entry.amountMinor, entry.currency) : '',
  );
  const [currency, setCurrency] = useState(entry?.currency ?? 'USD');
  const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const amountMinor = toMinorUnits(amount, currency);
    if (amountMinor === null) {
      setError('Enter a valid amount.');
      return;
    }
    setError(null);
    const ok = await onSubmit({
      category,
      amountMinor,
      currency: currency.toUpperCase(),
      note: note.trim() || undefined,
    });
    if (ok && !entry) {
      setAmount('');
      setNote('');
    }
  }

  return (
    <form className={styles.inlineForm} onSubmit={submit} noValidate>
      <div className={styles.inlineGrid}>
        <SelectField
          label="Category"
          value={category}
          onChange={(event) =>
            setCategory(
              event.target.value as Schemas['CreateBudgetEntryDto']['category'],
            )
          }
          options={[...BUDGET_CATEGORIES]}
        />
        <TextField
          label="Amount"
          type="number"
          min={0}
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          error={error ?? undefined}
        />
        <TextField
          label="Currency"
          value={currency}
          maxLength={3}
          onChange={(event) => setCurrency(event.target.value.toUpperCase())}
        />
        <TextField
          label="Note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <div className={styles.inlineActions}>
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" variant="primary" loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function AddBudgetForm({
  pending,
  onSubmit,
}: {
  pending: boolean;
  onSubmit: (data: Schemas['CreateBudgetEntryDto']) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button
        variant="secondary"
        size="compact"
        iconStart={Plus}
        onClick={() => setOpen(true)}
      >
        Add budget entry
      </Button>
    );
  }
  return (
    <BudgetFields
      pending={pending}
      submitLabel="Add budget entry"
      onSubmit={async (data) => {
        const ok = await onSubmit(data as Schemas['CreateBudgetEntryDto']);
        if (ok) setOpen(false);
        return ok;
      }}
      onCancel={() => setOpen(false)}
    />
  );
}

function TransportItem({
  cost,
  cities,
  busy,
  onUpdate,
  onDelete,
}: {
  cost: PlannerTransport;
  cities: CityOption[];
  busy: string | null;
  onUpdate: (patch: Schemas['UpdateTransportCostDto']) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const cityName = (id: string) =>
    cities.find((city) => city.value === id)?.label ?? id;
  return (
    <li className={styles.transportItem}>
      <div className={styles.transportRow}>
        <span>
          {cost.mode} {cityName(cost.fromCityId)} → {cityName(cost.toCityId)}
        </span>
        <strong>{formatMoney(cost.amountMinor, cost.currency)}</strong>
      </div>
      <div className={styles.rowActions}>
        <Button
          variant="secondary"
          size="compact"
          iconStart={editing ? X : Pencil}
          onClick={() => setEditing((value) => !value)}
        >
          {editing ? 'Close' : 'Edit'}
        </Button>
        <Button
          variant="secondary"
          size="compact"
          iconStart={Trash2}
          loading={busy === `transport-${cost._id}`}
          onClick={onDelete}
        >
          Delete
        </Button>
      </div>
      {editing ? (
        <TransportFields
          cost={cost}
          cities={cities}
          pending={busy === `transport-${cost._id}`}
          submitLabel="Save transport cost"
          onSubmit={async (data) => {
            const ok = await onUpdate(data);
            if (ok) setEditing(false);
            return ok;
          }}
          onCancel={() => setEditing(false)}
        />
      ) : null}
    </li>
  );
}

function TransportFields({
  cost,
  cities,
  pending,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  cost?: PlannerTransport;
  cities: CityOption[];
  pending: boolean;
  submitLabel: string;
  onSubmit: (
    data: Schemas['CreateTransportCostDto'] | Schemas['UpdateTransportCostDto'],
  ) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [mode, setMode] = useState(cost?.mode ?? 'train');
  const [fromCityId, setFrom] = useState(
    cost?.fromCityId ?? cities[0]?.value ?? '',
  );
  const [toCityId, setTo] = useState(cost?.toCityId ?? cities[0]?.value ?? '');
  const [amount, setAmount] = useState(
    cost ? fromMinorUnits(cost.amountMinor, cost.currency) : '',
  );
  const [currency, setCurrency] = useState(cost?.currency ?? 'USD');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const amountMinor = toMinorUnits(amount, currency);
    if (amountMinor === null) {
      setError('Enter a valid amount.');
      return;
    }
    setError(null);
    const ok = await onSubmit({
      mode,
      fromCityId,
      toCityId,
      amountMinor,
      currency: currency.toUpperCase(),
    });
    if (ok && !cost) {
      setAmount('');
    }
  }

  return (
    <form className={styles.inlineForm} onSubmit={submit} noValidate>
      <div className={styles.inlineGrid}>
        <SelectField
          label="Mode"
          value={mode}
          onChange={(event) =>
            setMode(event.target.value as PlannerTransport['mode'])
          }
          options={[...TRANSPORT_MODES]}
        />
        <SelectField
          label="From city"
          value={fromCityId}
          onChange={(event) => setFrom(event.target.value)}
          options={cities}
        />
        <SelectField
          label="To city"
          value={toCityId}
          onChange={(event) => setTo(event.target.value)}
          options={cities}
        />
        <TextField
          label="Amount"
          type="number"
          min={0}
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          error={error ?? undefined}
        />
        <TextField
          label="Currency"
          value={currency}
          maxLength={3}
          onChange={(event) => setCurrency(event.target.value.toUpperCase())}
        />
      </div>
      <div className={styles.inlineActions}>
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" variant="primary" loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function AddTransportForm({
  cities,
  pending,
  onSubmit,
}: {
  cities: CityOption[];
  pending: boolean;
  onSubmit: (
    data:
      | Omit<Schemas['CreateTransportCostDto'], 'dayId'>
      | Schemas['UpdateTransportCostDto'],
  ) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button
        variant="secondary"
        size="compact"
        iconStart={Plus}
        onClick={() => setOpen(true)}
      >
        Add transport cost
      </Button>
    );
  }
  return (
    <TransportFields
      cities={cities}
      pending={pending}
      submitLabel="Add transport cost"
      onSubmit={async (data) => {
        const ok = await onSubmit(data);
        if (ok) setOpen(false);
        return ok;
      }}
      onCancel={() => setOpen(false)}
    />
  );
}
