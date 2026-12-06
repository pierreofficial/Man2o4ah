'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { blogHref } from './blog';
import styles from './blog.module.css';

export type BlogSearchFormProps = {
  initialQ?: string;
  /** The tag filter stays active when searching. */
  tag?: string;
};

/** Keyword search for `/blog`; the URL is the state (frontend.md section 4). */
export function BlogSearchForm({ initialQ, tag }: BlogSearchFormProps) {
  const router = useRouter();
  const [q, setQ] = useState(initialQ ?? '');

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    router.push(blogHref({ q: q.trim() || undefined, tag, page: 1 }));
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
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder="Title, tag or author"
        iconStart={Search}
      />
      <Button type="submit" variant="secondary">
        Search
      </Button>
    </form>
  );
}
