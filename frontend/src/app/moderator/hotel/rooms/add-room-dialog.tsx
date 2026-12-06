'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ErrorBanner } from '@/components/ui/error-banner';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api/client';
import { ErrorCode, isApiError } from '@/lib/api/errors';
import type { Schemas } from '@/lib/api/types';
import {
  roomPayload,
  roomSchema,
  type RoomValues,
} from '@/lib/validation/room';
import styles from './rooms.module.css';

const defaults: RoomValues = {
  name: '',
  type: '',
  beds: '1',
  maxOccupancy: '1',
  price: '',
};

export function AddRoomDialog({ hotelId }: { hotelId: string }) {
  const [open, setOpen] = useState(false);
  const formId = useId();
  const router = useRouter();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<RoomValues>({
    resolver: zodResolver(roomSchema),
    defaultValues: defaults,
  });

  const save = handleSubmit(async (values) => {
    clearErrors('root');
    try {
      await apiFetch<Schemas['RoomResponseDto']>(
        `/hotels/${encodeURIComponent(hotelId)}/rooms`,
        { method: 'POST', json: roomPayload(values) },
      );
      reset(defaults);
      setOpen(false);
      toast.success('Room added');
      router.refresh();
    } catch (error) {
      if (isApiError(error, ErrorCode.Conflict) && error.statusCode === 409) {
        setError(
          'name',
          {
            type: 'server',
            message:
              'A room with this number or name already exists in your hotel.',
          },
          { shouldFocus: true },
        );
        return;
      }
      if (isApiError(error)) {
        const messages = error.fieldErrors();
        for (const field of [
          'name',
          'type',
          'beds',
          'maxOccupancy',
          'price',
        ] as const) {
          const message =
            messages[field === 'price' ? 'pricePerNightMinor' : field];
          if (message) setError(field, { type: 'server', message });
        }
      }
      setError('root', {
        message: isApiError(error)
          ? error.message
          : "We couldn't add the room. Try again.",
      });
    }
  });

  return (
    <>
      <Button variant="primary" iconStart={Plus} onClick={() => setOpen(true)}>
        Add room
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add room"
        dismissible={!isSubmitting}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              loading={isSubmitting}
            >
              Add room
            </Button>
          </>
        }
      >
        <p className={styles.description}>
          Each room is one bookable unit. Its number or name must be unique in
          your hotel, ignoring case.
        </p>
        <form id={formId} onSubmit={save} noValidate>
          <fieldset className={styles.fields} disabled={isSubmitting}>
            <legend className="visually-hidden">Room details</legend>
            <TextField
              label="Room number or name"
              required
              error={errors.name?.message}
              {...register('name')}
            />
            <TextField
              label="Room type"
              required
              maxLength={50}
              placeholder="Deluxe King"
              error={errors.type?.message}
              {...register('type')}
            />
            <div className={styles.row}>
              <TextField
                label="Beds"
                required
                type="number"
                min={1}
                step={1}
                error={errors.beds?.message}
                {...register('beds')}
              />
              <TextField
                label="Maximum guests"
                required
                type="number"
                min={1}
                step={1}
                error={errors.maxOccupancy?.message}
                {...register('maxOccupancy')}
              />
            </div>
            <TextField
              label="Price per night (USD)"
              required
              inputMode="decimal"
              hint="From $0.01 to $100,000.00. Up to 2 decimal places."
              error={errors.price?.message}
              {...register('price')}
            />
          </fieldset>
          {errors.root?.message && (
            <ErrorBanner message={errors.root.message} />
          )}
        </form>
      </Dialog>
    </>
  );
}
