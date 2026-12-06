'use client';

import { Copy } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  AdminModerationControls,
  ReportButton,
  type ModerationViewer,
} from '@/components/moderation';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import type { Schemas } from '@/lib/api/types';
import { loginUrl } from '@/lib/routes';
import { getViewerRole } from './actions';
import styles from './public-itinerary.module.css';

export type PublicItineraryActionsProps = {
  itineraryId: string;
  /** Author id, used by the author link revalidation after moderation. */
  ownerId: string;
};

/**
 * Client islands on the ISR public itinerary page: clone, report and the
 * admin hide/delete controls. The viewer role is loaded through a server
 * action so the page never reads cookies (frontend.md section 6).
 */
export function PublicItineraryActions({
  itineraryId,
  ownerId,
}: PublicItineraryActionsProps) {
  const router = useRouter();
  const toast = useToast();
  const [viewer, setViewer] = useState<ModerationViewer | null | undefined>(
    undefined,
  );
  const [cloning, setCloning] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getViewerRole()
      .then((role) => {
        if (active) setViewer(role ? { role } : null);
      })
      .catch(() => {
        if (active) setViewer(null);
      });
    return () => {
      active = false;
    };
  }, []);

  async function onClone() {
    if (cloning) return;
    setCloning(true);
    setCloneError(null);
    try {
      const cloned = await apiFetch<Schemas['ItineraryDetailResponseDto']>(
        `/itineraries/${itineraryId}/clone`,
        { method: 'POST' },
      );
      toast.success('Itinerary cloned to your itineraries.');
      router.push(`/itineraries/${cloned._id}`);
    } catch (error) {
      // A guest (or an expired session) goes to login and comes back here.
      if (isApiError(error) && error.statusCode === 401) {
        router.push(loginUrl(`/explore/${itineraryId}`));
        return;
      }
      setCloneError(
        isApiError(error)
          ? error.message
          : 'Could not clone this itinerary. Please try again.',
      );
    } finally {
      setCloning(false);
    }
  }

  return (
    <div className={styles.actions}>
      <div className={styles.actionRow}>
        <Button
          variant="primary"
          iconStart={Copy}
          onClick={onClone}
          loading={cloning}
        >
          Clone to my itineraries
        </Button>
        {viewer === undefined ? null : (
          <ReportButton
            viewer={viewer}
            targetType="itinerary"
            targetId={itineraryId}
            authorId={ownerId}
          />
        )}
      </div>
      {cloneError ? (
        <p role="alert" className={styles.actionError}>
          {cloneError}
        </p>
      ) : null}
      {viewer === undefined ? null : (
        <AdminModerationControls
          viewer={viewer}
          targetType="itinerary"
          targetId={itineraryId}
          authorId={ownerId}
          redirectAfterDelete="/explore"
        />
      )}
    </div>
  );
}
