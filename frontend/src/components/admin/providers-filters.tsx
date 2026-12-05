'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import {
  providerFilterSchema,
  type ProviderFilterFormInput,
  type ProviderFilterValues,
} from '@/lib/validation/providers';
import {
  providersHref,
  type ProviderStatusFilter,
  type ProviderTypeFilter,
} from './providers';
import styles from './providers.module.css';

export type ProvidersFiltersProps = {
  type?: ProviderTypeFilter;
  status?: ProviderStatusFilter;
  q?: string;
};

const TYPE_OPTIONS = [
  { value: 'all', label: 'All types' },
  { value: 'airline', label: 'Airlines' },
  { value: 'hotel', label: 'Hotels' },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const emptySubscribe = () => () => {};

/** Selects apply immediately; text search submits on Enter or Search. */
export function ProvidersFilters({ type, status, q }: ProvidersFiltersProps) {
  const router = useRouter();
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProviderFilterFormInput, unknown, ProviderFilterValues>({
    resolver: zodResolver(providerFilterSchema),
    defaultValues: {
      type: type ?? 'all',
      status: status ?? 'all',
      q: q ?? '',
    },
  });

  const prevPropsRef = useRef({ type, status, q });
  useEffect(() => {
    const prev = prevPropsRef.current;
    if (prev.type === type && prev.status === status && prev.q === q) {
      return;
    }
    prevPropsRef.current = { type, status, q };
    reset({
      type: type ?? 'all',
      status: status ?? 'all',
      q: q ?? '',
    });
  }, [reset, type, status, q]);

  const onSubmit = (values: ProviderFilterValues) => {
    reset({
      type: values.type,
      status: values.status,
      q: values.q ?? '',
    });
    router.push(
      providersHref({
        type: values.type === 'all' ? undefined : values.type,
        status: values.status === 'all' ? undefined : values.status,
        q: values.q,
        page: 1,
      }),
    );
  };

  const handleClear = () => {
    reset({ type: 'all', status: 'all', q: '' });
    router.push('/admin/providers');
  };

  const applyFilters = handleSubmit(onSubmit);

  return (
    <form
      className={styles.filtersForm}
      onSubmit={applyFilters}
      noValidate
      aria-label="Filter providers"
      data-hydrated={hydrated ? 'true' : undefined}
    >
      <div className={styles.filterField}>
        <SelectField
          label="Type"
          options={TYPE_OPTIONS}
          error={errors.type?.message}
          {...register('type', { onChange: applyFilters })}
        />
      </div>
      <div className={styles.filterField}>
        <SelectField
          label="Status"
          options={STATUS_OPTIONS}
          error={errors.status?.message}
          {...register('status', { onChange: applyFilters })}
        />
      </div>
      <div className={styles.searchField}>
        <TextField
          label="Search"
          placeholder="Name or airline code"
          error={errors.q?.message}
          {...register('q')}
        />
      </div>
      <div className={styles.filterActions}>
        <Button type="submit" variant="primary">
          Search
        </Button>
        <Button type="button" variant="secondary" onClick={handleClear}>
          Clear
        </Button>
      </div>
    </form>
  );
}
