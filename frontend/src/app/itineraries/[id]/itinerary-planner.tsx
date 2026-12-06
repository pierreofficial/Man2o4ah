'use client';

import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, tabPanelProps } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import type { Schemas } from '@/lib/api/types';
import { BudgetView } from './budget-view';
import { DayList } from './day-list';
import { DayPanel } from './day-panel';
import { PlannerHeader, type CountryOption } from './planner-header';
import {
  moveItem,
  plannerHref,
  type PlannerDay,
  type PlannerView,
} from './planner';
import styles from './planner.module.css';

type Itinerary = Schemas['ItineraryDetailResponseDto'];
type CityOption = { value: string; label: string };

const MAX_DAYS = 60;

export type ItineraryPlannerProps = {
  itinerary: Itinerary;
  countries: CountryOption[];
  cities: CityOption[];
  initialView: PlannerView;
  initialDayId?: string;
  budgetSummary: Schemas['BudgetSummaryResponseDto'] | null;
};

function messageOf(error: unknown): string {
  return isApiError(error)
    ? error.message
    : 'Something went wrong. Please try again.';
}

/** Client planner: URL-synced day/view, metadata header and all day mutations. */
export function ItineraryPlanner({
  itinerary: initial,
  countries,
  cities,
  initialView,
  initialDayId,
  budgetSummary,
}: ItineraryPlannerProps) {
  const router = useRouter();
  const toast = useToast();
  const [itinerary, setItinerary] = useState(initial);
  const [source, setSource] = useState(initial);

  // The server re-renders after every mutation: follow its data.
  if (source !== initial) {
    setSource(initial);
    setItinerary(initial);
  }

  const [nav, setNav] = useState({
    source: `${initialView}|${initialDayId ?? ''}`,
    view: initialView,
    dayId: initialDayId ?? initial.days[0]?._id ?? '',
  });
  const incoming = `${initialView}|${initialDayId ?? ''}`;
  if (nav.source !== incoming) {
    setNav({
      source: incoming,
      view: initialView,
      dayId: initialDayId ?? itinerary.days[0]?._id ?? '',
    });
  }

  const [dayToDelete, setDayToDelete] = useState<PlannerDay | null>(null);
  const [deletingDay, setDeletingDay] = useState(false);
  const [confirmDeleteItinerary, setConfirmDeleteItinerary] = useState(false);
  const [deletingItinerary, setDeletingItinerary] = useState(false);
  const [newCity, setNewCity] = useState(cities[0]?.value ?? '');
  const [addingDay, setAddingDay] = useState(false);

  const orderedDays = [...itinerary.days].sort(
    (a, b) => a.dayNumber - b.dayNumber,
  );
  const selectedDay =
    orderedDays.find((day) => day._id === nav.dayId) ?? orderedDays[0];
  const cityNames = Object.fromEntries(
    cities.map((city) => [city.value, city.label]),
  );

  function openDay(dayId: string) {
    setNav({ source: `plan|${dayId}`, view: 'plan', dayId });
    router.replace(plannerHref(itinerary._id, { day: dayId, view: 'plan' }), {
      scroll: false,
    });
  }

  function openView(view: PlannerView) {
    const dayId = selectedDay?._id ?? '';
    setNav({ source: `${view}|${dayId}`, view, dayId });
    router.replace(plannerHref(itinerary._id, { day: dayId, view }), {
      scroll: false,
    });
  }

  async function patchItinerary(patch: Schemas['UpdateItineraryDto']) {
    try {
      await apiFetch(`/itineraries/${itinerary._id}`, {
        method: 'PATCH',
        json: patch,
      });
      toast.success('Itinerary saved.');
      router.refresh();
    } catch (error) {
      toast.error(messageOf(error));
      throw error;
    }
  }

  async function reorder(ordered: PlannerDay[], from: number, to: number) {
    if (from === to || to < 0 || to >= ordered.length) return;
    try {
      await apiFetch(`/itineraries/${itinerary._id}/days/reorder`, {
        method: 'PATCH',
        json: { dayIds: moveItem(ordered, from, to).map((day) => day._id) },
      });
      toast.success('Days reordered.');
      router.refresh();
    } catch (error) {
      toast.error(messageOf(error));
    }
  }

  async function moveDay(dayId: string, direction: 'up' | 'down') {
    const from = orderedDays.findIndex((day) => day._id === dayId);
    await reorder(orderedDays, from, direction === 'up' ? from - 1 : from + 1);
  }

  async function dropDay(fromId: string, toId: string) {
    const from = orderedDays.findIndex((day) => day._id === fromId);
    const to = orderedDays.findIndex((day) => day._id === toId);
    await reorder(orderedDays, from, to);
  }

  async function addDay() {
    if (itinerary.days.length >= MAX_DAYS) {
      toast.error(`An itinerary can have at most ${MAX_DAYS} days.`);
      return;
    }
    setAddingDay(true);
    try {
      await apiFetch(`/itineraries/${itinerary._id}/days`, {
        method: 'POST',
        json: { cityId: newCity },
      });
      toast.success('Day added.');
      router.refresh();
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setAddingDay(false);
    }
  }

  async function deleteDay() {
    if (!dayToDelete) return;
    setDeletingDay(true);
    try {
      await apiFetch(`/itineraries/${itinerary._id}/days/${dayToDelete._id}`, {
        method: 'DELETE',
      });
      toast.success('Day deleted.');
      setDayToDelete(null);
      router.refresh();
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setDeletingDay(false);
    }
  }

  async function deleteItinerary() {
    setDeletingItinerary(true);
    try {
      await apiFetch(`/itineraries/${itinerary._id}`, { method: 'DELETE' });
      toast.success('Itinerary deleted.');
      router.push('/itineraries');
    } catch (error) {
      toast.error(messageOf(error));
      setDeletingItinerary(false);
    }
  }

  const budgetLoading = nav.view === 'budget' && initialView !== 'budget';

  return (
    <>
      <PlannerHeader
        itinerary={itinerary}
        countries={countries}
        onPatch={patchItinerary}
        onDeleteRequest={() => setConfirmDeleteItinerary(true)}
      />

      <div className={styles.tabsRow}>
        <Tabs
          aria-label="Planner view"
          tabs={[
            { id: 'plan', label: 'Plan' },
            { id: 'budget', label: 'Budget' },
          ]}
          selectedId={nav.view}
          onSelect={(id) => openView(id as PlannerView)}
        />
      </div>

      {nav.view === 'plan' ? (
        <div {...tabPanelProps('plan')} className={styles.planLayout}>
          <div className={styles.sidebar}>
            <DayList
              days={itinerary.days}
              transport={itinerary.transportCosts}
              cityNames={cityNames}
              selectedDayId={selectedDay?._id ?? ''}
              onSelect={openDay}
              onMove={moveDay}
              onReorder={dropDay}
              onDelete={(day) => setDayToDelete(day)}
            />
            <div className={styles.addDayRow}>
              <SelectField
                label="New day city"
                value={newCity}
                onChange={(event) => setNewCity(event.target.value)}
                options={cities}
              />
              <Button
                variant="secondary"
                iconStart={Plus}
                onClick={addDay}
                loading={addingDay}
                disabled={itinerary.days.length >= MAX_DAYS}
              >
                Add day
              </Button>
            </div>
            {itinerary.days.length >= MAX_DAYS ? (
              <p className={`${styles.note} type-caption`}>
                This itinerary has the maximum of {MAX_DAYS} days.
              </p>
            ) : null}
          </div>

          {selectedDay ? (
            <DayPanel
              itineraryId={itinerary._id}
              day={selectedDay}
              transport={itinerary.transportCosts.filter(
                (cost) => cost.dayId === selectedDay._id,
              )}
              cities={cities}
              canDelete
              onChanged={() => router.refresh()}
              onDeleteDay={() => setDayToDelete(selectedDay)}
            />
          ) : (
            <section className={styles.panel}>
              <h2 className="type-section-title">No days yet</h2>
              <p className={styles.note}>
                Add the first day to start planning this itinerary.
              </p>
            </section>
          )}
        </div>
      ) : (
        <div {...tabPanelProps('budget')}>
          {budgetLoading ? (
            <Skeleton variant="block" height={240} />
          ) : (
            <BudgetView summary={budgetSummary} cityNames={cityNames} />
          )}
        </div>
      )}

      <ConfirmDialog
        open={dayToDelete !== null}
        title="Delete this day?"
        message={`Day ${dayToDelete?.dayNumber ?? ''} and its activities, budgets and transport costs will be deleted.`}
        confirmLabel="Delete day"
        destructive
        loading={deletingDay}
        onConfirm={deleteDay}
        onCancel={() => {
          if (!deletingDay) setDayToDelete(null);
        }}
      />

      <ConfirmDialog
        open={confirmDeleteItinerary}
        title="Delete this itinerary?"
        message={`"${itinerary.title}" and all of its days will be permanently deleted.`}
        confirmLabel="Delete itinerary"
        destructive
        loading={deletingItinerary}
        onConfirm={deleteItinerary}
        onCancel={() => {
          if (!deletingItinerary) setConfirmDeleteItinerary(false);
        }}
      />
    </>
  );
}
