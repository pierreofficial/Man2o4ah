import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FileText, PenSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { BlogSearchForm } from '@/components/blog/blog-search-form';
import { PostCard } from '@/components/blog/post-card';
import {
  blogHref,
  KEYWORD_MAX,
  keywordError,
  parseBlogQuery,
  visibleTags,
} from '@/components/blog/blog';
import styles from '@/components/blog/blog.module.css';
import { loadPublishedPosts } from './data';

export const metadata: Metadata = {
  title: 'Blog | Voyara',
  description: 'Travel stories and itineraries shared by the Voyara community.',
  robots: { index: true, follow: true },
};

type SearchParams = Record<string, string | string[] | undefined>;

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = parseBlogQuery(await searchParams);
  // A shared URL over the DTO limit is handled here, before the backend 400s it.
  const qError = keywordError(query.q);
  const data = qError ? null : await loadPublishedPosts(query);

  if (data) {
    if (data.total > 0 && query.page > data.totalPages) {
      redirect(blogHref({ ...query, page: data.totalPages }));
    }
    if (data.total === 0 && query.page > 1) {
      redirect(blogHref({ ...query, page: 1 }));
    }
  }

  const tags = visibleTags(
    data?.items.map((post) => post.tags) ?? [],
    query.tag,
  );
  const hasFilters = Boolean(query.q || query.tag);

  return (
    <main id="main" className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className="type-page-title">Blog</h1>
          <p className={`${styles.subtitle} type-body-sm`}>
            Travel stories and itineraries shared by the Voyara community.
          </p>
        </div>
        <Button variant="primary" iconStart={PenSquare} href="/blog/new">
          Write a post
        </Button>
      </header>

      <div className={styles.filters}>
        <BlogSearchForm
          initialQ={query.q}
          tag={query.tag}
          error={qError ?? undefined}
        />
        {tags.length > 0 ? (
          <nav aria-label="Filter posts by tag" className={styles.tagList}>
            <span className={`${styles.tagLabel} type-body-sm`}>Tags:</span>
            {tags.map((tag) => {
              const active = query.tag === tag;
              return (
                <Link
                  key={tag}
                  href={blogHref({
                    q: query.q,
                    tag: active ? undefined : tag,
                    page: 1,
                  })}
                  className={styles.tag}
                  aria-current={active ? 'page' : undefined}
                  aria-label={
                    active ? `Clear tag ${tag}` : `Filter by tag ${tag}`
                  }
                >
                  {tag}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>

      {data === null ? (
        <EmptyState
          icon={FileText}
          title="Search keyword is too long"
          description={`Searches are limited to ${KEYWORD_MAX} characters. Shorten the keyword or clear it to see every post.`}
          action={
            <Button
              variant="secondary"
              href={blogHref({ tag: query.tag, page: 1 })}
            >
              Clear keyword
            </Button>
          }
        />
      ) : data.items.length > 0 ? (
        <>
          <p className={`${styles.resultCount} type-body-sm`}>
            {data.total} {data.total === 1 ? 'post' : 'posts'} found
          </p>
          <ul className={styles.grid}>
            {data.items.map((post) => (
              <li key={post._id} className={styles.card}>
                <PostCard
                  id={post._id}
                  title={post.title}
                  titleAs="h2"
                  authorName={post.authorName}
                  publishedAt={post.publishedAt ?? post.createdAt}
                  excerpt={post.excerpt}
                  likeCount={post.likeCount}
                  commentCount={post.commentCount}
                  imageSrc={post.images[0]?.url}
                  imageAlt={post.title}
                />
              </li>
            ))}
          </ul>
          <div className={styles.paginationWrap}>
            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              hrefFor={(page) => blogHref({ ...query, page })}
            />
          </div>
        </>
      ) : (
        <EmptyState
          icon={FileText}
          title={hasFilters ? 'No posts match' : 'No posts yet'}
          description={
            hasFilters
              ? 'Try another keyword or tag.'
              : 'Be the first to share a travel story.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" href="/blog">
                Clear filters
              </Button>
            ) : (
              <Button variant="primary" href="/blog/new">
                Write a post
              </Button>
            )
          }
        />
      )}
    </main>
  );
}
