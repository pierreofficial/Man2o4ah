'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { DataTable } from '@/components/ui/data-table';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Pagination } from '@/components/ui/pagination';
import { StatusBadge } from '@/components/ui/status-badge';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import type { Schemas } from '@/lib/api/types';
import { formatDate, formatMoneyInput, parseMoney } from '@/lib/format';
import {
  availabilitySchema,
  blockSchema,
  roomEditSchema,
  type AvailabilityValues,
  type BlockValues,
  type RoomEditValues,
} from '@/lib/validation/room-management';
import styles from './room-management.module.css';

type Section = 'details' | 'availability' | 'blocks' | 'danger';
type Failure = {
  message: string;
  details: { field: string; message: string }[];
};
type Confirmation =
  | { kind: 'deactivate' | 'delete' }
  | { kind: 'unblock'; blockId: string }
  | ({ kind: 'block' } & BlockValues);

function FailureBox({ error }: { error?: Failure }) {
  if (!error) return null;
  return (
    <div className={styles.error}>
      <ErrorBanner message={error.message} />
      {error.details.length > 0 && (
        <ul aria-label="Conflict details">
          {error.details.map((detail, index) => (
            <li key={index}>
              {detail.field === 'reservationId'
                ? 'Reservation'
                : detail.field === 'blockId'
                  ? 'Block'
                  : detail.field}
              : {detail.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function RoomManagement({
  room,
  blocks,
  blockPageHrefs,
}: {
  room: Schemas['RoomResponseDto'];
  blocks: Schemas['PaginatedRoomBlocksResponseDto'];
  blockPageHrefs: { previous: string; next: string };
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState<Section | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Section, Failure>>>({});
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [rangePage, setRangePage] = useState(1);
  const base = `/hotels/${encodeURIComponent(room.hotelId)}/rooms/${encodeURIComponent(room._id)}`;
  const details = useForm<RoomEditValues>({
    resolver: zodResolver(roomEditSchema),
    defaultValues: {
      beds: String(room.beds),
      maxOccupancy: String(room.maxOccupancy),
      price: formatMoneyInput(room.pricePerNightMinor, 'USD'),
    },
  });
  const availability = useForm<AvailabilityValues>({
    resolver: zodResolver(availabilitySchema),
    defaultValues: { ranges: room.availability },
  });
  const ranges = useFieldArray({
    control: availability.control,
    name: 'ranges',
  });
  const block = useForm<BlockValues>({
    resolver: zodResolver(blockSchema),
    defaultValues: { fromDate: '', toDate: '' },
  });

  async function perform(
    section: Section,
    operation: () => Promise<void>,
    success: string,
  ) {
    setPending(section);
    setErrors((previous) => ({ ...previous, [section]: undefined }));
    try {
      await operation();
      toast.success(success);
      router.refresh();
    } catch (error) {
      const failure = isApiError(error)
        ? { message: error.message, details: error.details }
        : {
            message: "We couldn't save this change. Please try again.",
            details: [],
          };
      if (isApiError(error)) {
        const messages = error.fieldErrors();
        if (section === 'details') {
          for (const field of ['beds', 'maxOccupancy', 'price'] as const) {
            const message =
              messages[field === 'price' ? 'pricePerNightMinor' : field];
            if (message)
              details.setError(
                field,
                { type: 'server', message },
                { shouldFocus: true },
              );
          }
        } else if (section === 'blocks') {
          for (const field of ['fromDate', 'toDate'] as const) {
            if (messages[field])
              block.setError(
                field,
                { type: 'server', message: messages[field] },
                { shouldFocus: true },
              );
          }
        } else if (section === 'availability') {
          availability.setError('root', {
            type: 'server',
            message: error.message,
          });
        }
      }
      setErrors((previous) => ({ ...previous, [section]: failure }));
    } finally {
      setPending(null);
    }
  }

  const saveDetails = details.handleSubmit((values) =>
    perform(
      'details',
      async () => {
        const saved = await apiFetch<Schemas['RoomResponseDto']>(base, {
          method: 'PATCH',
          json: {
            beds: Number(values.beds),
            maxOccupancy: Number(values.maxOccupancy),
            pricePerNightMinor: parseMoney(values.price, 'USD'),
          },
        });
        details.reset({
          beds: String(saved.beds),
          maxOccupancy: String(saved.maxOccupancy),
          price: values.price,
        });
      },
      'Room details saved',
    ),
  );

  const saveAvailability = availability.handleSubmit(
    (values) =>
      perform(
        'availability',
        async () => {
          const saved = await apiFetch<Schemas['RoomResponseDto']>(
            `${base}/availability`,
            {
              method: 'PATCH',
              json: { op: 'SET_RANGES', ranges: values.ranges },
            },
          );
          availability.reset({ ranges: saved.availability });
          setRangePage(1);
        },
        'Bookable dates saved',
      ),
    (invalid) => {
      const index = Object.keys(invalid.ranges ?? {}).find((key) =>
        /^\d+$/.test(key),
      );
      if (index !== undefined) setRangePage(Math.floor(Number(index) / 10) + 1);
    },
  );

  const saveBlock = block.handleSubmit((values) => {
    setErrors((previous) => ({ ...previous, blocks: undefined }));
    setConfirm({ kind: 'block', ...values });
  });

  const confirmChange = () => {
    if (!confirm) return;
    const selected = confirm;
    const section =
      selected.kind === 'unblock' || selected.kind === 'block'
        ? 'blocks'
        : 'danger';
    return perform(
      section,
      async () => {
        if (selected.kind === 'unblock') {
          await apiFetch(`${base}/availability`, {
            method: 'PATCH',
            json: { op: 'UNBLOCK', blockId: selected.blockId },
          });
          // Removing the last row of a block page must not leave an out-of-range URL.
          if (blocks.page > 1 && blocks.items.length === 1)
            router.replace(blockPageHrefs.previous);
        } else if (selected.kind === 'block') {
          await apiFetch<Schemas['RoomBlockResponseDto']>(
            `${base}/availability`,
            {
              method: 'PATCH',
              json: {
                op: 'BLOCK',
                fromDate: selected.fromDate,
                toDate: selected.toDate,
              },
            },
          );
          block.reset();
        } else if (selected.kind === 'deactivate') {
          await apiFetch(base, { method: 'PATCH', json: { isActive: false } });
        } else {
          await apiFetch(base, { method: 'DELETE' });
          router.push('/moderator/hotel/rooms');
        }
        setConfirm(null);
      },
      selected.kind === 'unblock'
        ? 'Block removed'
        : selected.kind === 'block'
          ? 'Dates blocked'
          : selected.kind === 'delete'
            ? 'Room deleted'
            : 'Room deactivated',
    );
  };
  const rangeTotalPages = Math.max(1, Math.ceil(ranges.fields.length / 10));
  const displayedRangePage = Math.min(rangePage, rangeTotalPages);

  return (
    <div className={styles.stack}>
      <section className={styles.box} aria-labelledby="room-details-title">
        <h2 id="room-details-title" className="type-box-title">
          Room details
        </h2>
        <StatusBadge
          label={room.isActive ? 'Active' : 'Inactive'}
          tone={room.isActive ? 'success' : 'neutral'}
        />
        <p className={styles.description}>
          Changes apply to new reservations. Existing reservations keep their
          price and guests.
        </p>
        <form onSubmit={saveDetails} noValidate>
          <fieldset
            disabled={pending !== null || details.formState.isSubmitting}
            className={styles.fields}
          >
            <legend className="visually-hidden">Edit room details</legend>
            <div className={styles.row}>
              <TextField
                label="Beds"
                type="number"
                required
                min={1}
                step={1}
                error={details.formState.errors.beds?.message}
                {...details.register('beds')}
              />
              <TextField
                label="Maximum guests"
                type="number"
                required
                min={1}
                step={1}
                error={details.formState.errors.maxOccupancy?.message}
                {...details.register('maxOccupancy')}
              />
            </div>
            <TextField
              label="Price per night (USD)"
              required
              inputMode="decimal"
              error={details.formState.errors.price?.message}
              {...details.register('price')}
            />
            <Button
              type="submit"
              variant="primary"
              loading={pending === 'details'}
            >
              Save room details
            </Button>
          </fieldset>
        </form>
        <FailureBox error={errors.details} />
      </section>

      <section className={styles.box} aria-labelledby="bookable-title">
        <h2 id="bookable-title" className="type-box-title">
          Bookable dates
        </h2>
        <p className={styles.description}>
          Both dates are bookable nights, not checkout dates. One-night ranges
          and past dates are allowed. Overlaps are rejected; adjacent ranges are
          merged on save.
        </p>
        <form onSubmit={saveAvailability} noValidate>
          <fieldset
            disabled={pending !== null || availability.formState.isSubmitting}
            className={styles.fields}
          >
            <legend className="visually-hidden">Edit bookable dates</legend>
            {ranges.fields.length === 0 && (
              <p>
                No bookable dates yet. Add a range to open this room for
                booking.
              </p>
            )}
            {ranges.fields
              .slice((displayedRangePage - 1) * 10, displayedRangePage * 10)
              .map((field, offset) => {
                const index = (displayedRangePage - 1) * 10 + offset;
                return (
                  <fieldset className={styles.range} key={field.id}>
                    <legend className="type-label">Range {index + 1}</legend>
                    <div className={styles.row}>
                      <TextField
                        label={`First bookable night ${index + 1}`}
                        type="date"
                        required
                        error={
                          availability.formState.errors.ranges?.[index]
                            ?.fromDate?.message
                        }
                        {...availability.register(`ranges.${index}.fromDate`)}
                      />
                      <TextField
                        label={`Last bookable night ${index + 1}`}
                        type="date"
                        required
                        error={
                          availability.formState.errors.ranges?.[index]?.toDate
                            ?.message
                        }
                        {...availability.register(`ranges.${index}.toDate`)}
                      />
                    </div>
                    <Button
                      variant="secondary"
                      onClick={() => ranges.remove(index)}
                    >
                      Remove range {index + 1}
                    </Button>
                  </fieldset>
                );
              })}
            {rangeTotalPages > 1 && (
              <nav
                aria-label="Bookable ranges pagination"
                className={styles.actions}
              >
                <Button
                  disabled={displayedRangePage === 1}
                  onClick={() => setRangePage(displayedRangePage - 1)}
                >
                  Previous ranges
                </Button>
                <span aria-current="page">
                  Page {displayedRangePage} of {rangeTotalPages}
                </span>
                <Button
                  disabled={displayedRangePage === rangeTotalPages}
                  onClick={() => setRangePage(displayedRangePage + 1)}
                >
                  Next ranges
                </Button>
              </nav>
            )}
            <div className={styles.actions}>
              <Button
                variant="secondary"
                onClick={() => {
                  ranges.append({ fromDate: '', toDate: '' });
                  setRangePage(Math.floor(ranges.fields.length / 10) + 1);
                }}
              >
                Add bookable range
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={pending === 'availability'}
              >
                Save bookable dates
              </Button>
            </div>
          </fieldset>
        </form>
        <FailureBox error={errors.availability} />
      </section>

      <section className={styles.box} aria-labelledby="blocks-title">
        <h2 id="blocks-title" className="type-box-title">
          Blocked dates
        </h2>
        <p className={styles.description}>
          Blocks include both endpoints, up to 365 nights. Reserved nights
          cannot be blocked.
        </p>
        <form onSubmit={saveBlock} noValidate>
          <fieldset
            disabled={pending !== null || block.formState.isSubmitting}
            className={styles.fields}
          >
            <legend className="visually-hidden">Block dates</legend>
            <div className={styles.row}>
              <TextField
                label="First blocked night"
                type="date"
                required
                error={block.formState.errors.fromDate?.message}
                {...block.register('fromDate')}
              />
              <TextField
                label="Last blocked night"
                type="date"
                required
                error={block.formState.errors.toDate?.message}
                {...block.register('toDate')}
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              loading={pending === 'blocks'}
            >
              Block dates
            </Button>
          </fieldset>
        </form>
        <DataTable
          caption="Saved room blocks"
          rows={blocks.items}
          rowKey={(item) => item.blockId}
          columns={[
            {
              key: 'fromDate',
              header: 'First night',
              render: (item) => formatDate(item.fromDate),
            },
            {
              key: 'toDate',
              header: 'Last night',
              render: (item) => formatDate(item.toDate),
            },
            {
              key: 'remove',
              header: 'Action',
              render: (item) => (
                <Button
                  size="compact"
                  disabled={pending !== null}
                  onClick={() => {
                    setErrors((previous) => ({
                      ...previous,
                      blocks: undefined,
                    }));
                    setConfirm({ kind: 'unblock', blockId: item.blockId });
                  }}
                >
                  Remove block
                </Button>
              ),
            },
          ]}
          empty={<p>No blocked dates.</p>}
          footer={
            <Pagination
              page={blocks.page}
              totalPages={blocks.totalPages}
              aria-label="Blocked dates pagination"
              hrefFor={(page) =>
                page < blocks.page
                  ? blockPageHrefs.previous
                  : blockPageHrefs.next
              }
            />
          }
        />
        {confirm?.kind !== 'unblock' && confirm?.kind !== 'block' && (
          <FailureBox error={errors.blocks} />
        )}
      </section>

      <section className={styles.box} aria-labelledby="room-actions-title">
        <h2 id="room-actions-title" className="type-box-title">
          Room actions
        </h2>
        <p className={styles.description}>
          Deactivation removes the room from search. Deletion is permanent and
          allowed only if the room has never been reserved.
        </p>
        {room.hasEverBeenReserved && (
          <p>This room has been reserved before and cannot be deleted.</p>
        )}
        <div className={styles.actions}>
          <Button
            variant="danger"
            disabled={!room.isActive || pending !== null}
            onClick={() => {
              setErrors((previous) => ({ ...previous, danger: undefined }));
              setConfirm({ kind: 'deactivate' });
            }}
          >
            Deactivate room
          </Button>
          <Button
            variant="danger"
            disabled={room.hasEverBeenReserved || pending !== null}
            onClick={() => {
              setErrors((previous) => ({ ...previous, danger: undefined }));
              setConfirm({ kind: 'delete' });
            }}
          >
            Delete room
          </Button>
        </div>
        {!confirm && <FailureBox error={errors.danger} />}
      </section>
      <ConfirmDialog
        open={confirm !== null}
        destructive
        title={
          confirm?.kind === 'delete'
            ? 'Delete this room?'
            : confirm?.kind === 'unblock'
              ? 'Remove this block?'
              : confirm?.kind === 'block'
                ? 'Block these dates?'
                : 'Deactivate this room?'
        }
        message={
          confirm?.kind === 'delete'
            ? 'The room and all its blocks will be permanently deleted.'
            : confirm?.kind === 'unblock'
              ? "These nights will follow the room's bookable dates again."
              : confirm?.kind === 'block'
                ? `${formatDate(confirm.fromDate)} through ${formatDate(confirm.toDate)} (inclusive) will be unavailable for booking.`
                : 'Guests will no longer find this room in search.'
        }
        confirmLabel={
          confirm?.kind === 'delete'
            ? 'Delete room'
            : confirm?.kind === 'unblock'
              ? 'Remove block'
              : confirm?.kind === 'block'
                ? 'Block dates'
                : 'Deactivate room'
        }
        loading={pending !== null}
        onCancel={() => setConfirm(null)}
        onConfirm={confirmChange}
      >
        <FailureBox
          error={
            confirm?.kind === 'unblock' || confirm?.kind === 'block'
              ? errors.blocks
              : errors.danger
          }
        />
      </ConfirmDialog>
    </div>
  );
}
