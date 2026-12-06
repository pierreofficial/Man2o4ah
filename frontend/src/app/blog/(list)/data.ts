import 'server-only';
import { serverFetch } from '@/lib/api/server';
import { withQuery } from '@/lib/api/query';
import type { Schemas } from '@/lib/api/types';
import { PAGE_SIZE, type BlogQuery } from '@/components/blog/blog';

/**
 * `GET /api/posts?q&tag&page&limit` (BLG-02, BLG-08, BLG-09, GEN-05):
 * published posts only, in the backend's order (likes + comments).
 */
export async function loadPublishedPosts(
  query: BlogQuery,
): Promise<Schemas['PaginatedPublishedPostsResponseDto']> {
  return serverFetch<Schemas['PaginatedPublishedPostsResponseDto']>(
    withQuery('/posts', {
      q: query.q,
      tag: query.tag,
      page: query.page,
      limit: PAGE_SIZE,
    }),
  );
}
