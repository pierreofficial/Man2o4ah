/** Page size for `GET /api/posts` (GEN-05, backend max 50). */
export const PAGE_SIZE = 10;

/** The published-blog criteria kept in the URL. */
export type BlogQuery = {
  q?: string;
  tag?: string;
  page: number;
};

function single(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return typeof value === 'string' ? value : undefined;
}

/** Reads `/blog?q&tag&page`, ignoring empty and malformed values. */
export function parseBlogQuery(
  searchParams: Record<string, string | string[] | undefined>,
): BlogQuery {
  const q = (single(searchParams.q) ?? '').trim();
  const tag = (single(searchParams.tag) ?? '').trim().toLowerCase();
  const rawPage = single(searchParams.page);
  const page = rawPage && /^[1-9]\d*$/.test(rawPage) ? Number(rawPage) : 1;
  return { page, ...(q ? { q } : {}), ...(tag ? { tag } : {}) };
}

/** Builds `/blog` keeping the active criteria (frontend.md section 8). */
export function blogHref(input: {
  q?: string;
  tag?: string;
  page?: number;
}): string {
  const query = new URLSearchParams();
  if (input.q) query.set('q', input.q);
  if (input.tag) query.set('tag', input.tag);
  const page = input.page && input.page > 1 ? input.page : 1;
  if (page > 1) query.set('page', String(page));
  const qs = query.toString();
  return qs ? `/blog?${qs}` : '/blog';
}

/** Tags shown as chips: the current page's tags plus the active one, deduplicated. */
export function visibleTags(
  tags: readonly string[][],
  active?: string,
): string[] {
  const all = tags.flat().map((tag) => tag.trim().toLowerCase());
  if (active) all.unshift(active.trim().toLowerCase());
  return [...new Set(all.filter(Boolean))];
}
