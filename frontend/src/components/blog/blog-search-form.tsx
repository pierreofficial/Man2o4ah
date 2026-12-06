'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { blogHref, keywordError } from './blog';
import styles from './blog.module.css';

export type BlogSearchFormProps = {
  initialQ?: string;
  /** The tag filter stays active when searching. */
  tag?: string;
  /** Server-side message for an over-limit keyword in the incoming URL. */
  error?: string;
};

type FormState = {
  /** URL keyword this state was built from. */
  source: string;
  q: string;
  error: string | null;
};

/** Keyword search for `/blog`; the URL is the state (frontend.md section 4). */
export function BlogSearchForm({ initialQ, tag, error }: BlogSearchFormProps) {
  const router = useRouter();
  const incomingQ = initialQ ?? '';
  const [state, setState] = useState<FormState>({
    source: incomingQ,
    q: incomingQ,
    error: error ?? null,
  });

  // Back/forward and "Clear filters" change the URL without remounting this
  // island: follow the incoming criteria instead of keeping stale text.
  if (state.source !== incomingQ) {
    setState({ source: incomingQ, q: incomingQ, error: error ?? null });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const q = state.q.trim();
    const message = keywordError(q);
    if (message) {
      setState((current) => ({ ...current, error: message }));
      return;
    }
    router.push(blogHref({ q: q || undefined, tag, page: 1 }));
  }

  return (
    <form
      role="search"
      aria-label="Search posts"
      className={styles.searchForm}
      onSubmit={onSubmit}
    >
      <TextField
        label="Search posts"
        type="search"
        value={state.q}
        error={state.error ?? undefined}
        onChange={(event) => {
          const q = event.target.value;
          setState((current) => ({ ...current, q, error: null }));
        }}
        placeholder="Title, tag or author"
        iconStart={Search}
      />
      <Button type="submit" variant="secondary">
        Search
      </Button>
    </form>
  );
}
