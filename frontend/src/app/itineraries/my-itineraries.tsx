'use client';

import { CalendarPlus, Map, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ItineraryCard } from '@/components/itineraries/itinerary-card';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import type { Schemas } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { NewItineraryDialog, type CountryOption } from './new-itinerary-dialog';
import styles from './my-itineraries.module.css';

type Itinerary = Schemas['ItineraryResponseDto'];

export type MyItinerariesProps = {
  items: Itinerary[];
  countries: CountryOption[];
};

/** The interactive part of P24's list: create dialog, cards and delete confirmation. */
export function MyItineraries({ items, countries }: MyItinerariesProps) {
  const router = useRouter();
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Itinerary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const countryName = (code: string) =>
    countries.find((country) => country.value === code)?.label ?? code;

  async function onDelete() {
    if (!toDelete || deleting) return;
    setDeleting(true);
    try {
      await apiFetch(`/itineraries/${toDelete._id}`, { method: 'DELETE' });
      toast.success('Itinerary deleted.');
      setToDelete(null);
      router.refresh();
    } catch (error) {
      toast.error(
        isApiError(error)
          ? error.message
          : 'Could not delete this itinerary. Please try again.',
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      {items.length > 0 ? (
        <div className={styles.toolbar}>
          <Button
            variant="primary"
            iconStart={CalendarPlus}
            onClick={() => setCreateOpen(true)}
          >
            New itinerary
          </Button>
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item._id} className={styles.item}>
              <ItineraryCard
                id={item._id}
                href={`/itineraries/${item._id}`}
                title={item.title}
                titleAs="h2"
                countries={item.countryCodes.map(countryName)}
                dayCount={item.dayCount}
              />
              <div className={styles.itemMeta}>
                <StatusBadge
                  tone={item.visibility === 'public' ? 'success' : 'neutral'}
                  label={item.visibility === 'public' ? 'Public' : 'Private'}
                />
                <span className={`${styles.metaText} type-caption`}>
                  Starts {formatDate(item.startDate, 'medium')}
                </span>
                <span className={`${styles.metaText} type-caption`}>
                  Updated {formatDate(item.updatedAt.slice(0, 10), 'short')}
                </span>
                <Button
                  variant="secondary"
                  size="compact"
                  iconStart={Trash2}
                  aria-label={`Delete ${item.title}`}
                  onClick={() => setToDelete(item)}
                  className={styles.delete}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Map}
          title="No itineraries yet"
          description="Plan a trip day by day and keep it here."
          action={
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              New itinerary
            </Button>
          }
        />
      )}

      <NewItineraryDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        countries={countries}
      />

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this itinerary?"
        message={`"${toDelete?.title ?? ''}" and all of its days will be permanently deleted.`}
        confirmLabel="Delete itinerary"
        destructive
        loading={deleting}
        onConfirm={onDelete}
        onCancel={() => {
          if (!deleting) setToDelete(null);
        }}
      />
    </>
  );
}
