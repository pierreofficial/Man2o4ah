import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { formatPostDate } from '@/components/blog/my-posts';
import { PostInteractive } from '@/components/blog/post-interactive';
import { ImageGallery } from '@/components/images/image-gallery';
import { TextLink } from '@/components/ui/text-link';
import { isApiError } from '@/lib/api/errors';
import { publicFetch } from '@/lib/api/server';
import type { Schemas } from '@/lib/api/types';
import styles from '@/components/blog/post-page.module.css';

export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

type PostDetail = Schemas['PostDetailResponseDto'];

function codePointExcerpt(text: string, maxChars = 160): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  const points = Array.from(normalized);
  if (points.length <= maxChars) return normalized;
  return `${points.slice(0, maxChars - 1).join('')}…`;
}

const loadPost = cache(async (id: string): Promise<PostDetail | null> => {
  if (!OBJECT_ID_RE.test(id)) {
    return null;
  }

  try {
    return await publicFetch<PostDetail>(`/posts/${id}`, {
      revalidate: 300,
      tags: [`post:${id}`],
    });
  } catch (error) {
    if (isApiError(error) && error.statusCode === 404) {
      return null;
    }
    throw error;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const post = await loadPost(id);
  if (!post) {
    return { title: 'Post not found' };
  }
  return {
    title: post.title,
    description: codePointExcerpt(post.excerpt || post.body, 160),
  };
}

export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = await loadPost(id);
  if (!post) {
    notFound();
  }

  const displayIso = post.publishedAt ?? post.createdAt;
  const galleryImages = post.images.map((image, index) => ({
    id: image._id,
    url: image.url,
    alt: `Image ${index + 1} of ${post.images.length} for ${post.title}`,
  }));

  return (
    <main id="main" className={styles.page}>
      <article className={styles.article}>
        <header className={styles.articleHeader}>
          <h1 className={`${styles.title} type-page-title`}>{post.title}</h1>
          <div className={`${styles.metaRow} type-body-sm`}>
            <TextLink href={`/authors/${post.authorId}`} prefetch={false}>
              {post.authorName ?? 'Traveler'}
            </TextLink>
            <span aria-hidden="true" className={styles.metaSeparator}>
              ·
            </span>
            <time dateTime={displayIso}>{formatPostDate(displayIso)}</time>
          </div>
        </header>

        {galleryImages.length > 0 && (
          <ImageGallery
            images={galleryImages}
            label={`Photos for ${post.title}`}
          />
        )}

        <div className={`${styles.body} type-body`}>{post.body}</div>

        {post.tags.length > 0 && (
          <ul className={styles.tags} aria-label="Post tags">
            {post.tags.map((tag) => (
              <li key={tag}>
                <Link
                  href={`/blog?tag=${encodeURIComponent(tag)}`}
                  prefetch={false}
                  className={styles.tagLink}
                >
                  #{tag}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </article>

      <PostInteractive
        postId={post._id}
        authorId={post.authorId}
        postTitle={post.title}
        initialLikeCount={post.likeCount}
        initialCommentCount={post.commentCount}
        isHidden={post.isHidden}
      />
    </main>
  );
}
