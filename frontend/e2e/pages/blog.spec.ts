import { randomUUID } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import type { Schemas } from '../../src/lib/api/types';
import { expect, test } from '../support/fixtures';

async function deletePost(
  request: APIRequestContext,
  id: string,
): Promise<void> {
  const res = await request.delete(`/api/posts/${id}`);
  expect([204, 404]).toContain(res.status());
}

test.describe('blog page', () => {
  test.use({ role: 'user' });

  test('searches published posts by keyword', async ({
    page,
    api,
    request,
  }) => {
    const marker = `Nile story ${randomUUID().slice(0, 8)}`;
    const post: Schemas['PostResponseDto'] = await api.createPost({
      title: marker,
      body: 'A short body about the Nile.',
      status: 'published',
      tags: ['egypt'],
    });

    try {
      await page.goto(`/blog?q=${encodeURIComponent(marker)}`);

      await expect(
        page.getByRole('searchbox', { name: 'Search posts' }),
      ).toHaveValue(marker);
      const card = page.getByRole('link', { name: marker });
      await expect(card).toBeVisible();
      await expect(card).toHaveAttribute('href', `/blog/${post._id}`);
      await expect(card).toHaveAccessibleDescription(/A short body/);
    } finally {
      await deletePost(request, post._id);
    }
  });

  test('filters by tag from the chip and clears it again', async ({
    page,
    api,
    request,
  }) => {
    const marker = `Tagged story ${randomUUID().slice(0, 8)}`;
    const tag = `tag${randomUUID().slice(0, 8)}`;
    const post = await api.createPost({
      title: marker,
      body: 'Tagged body.',
      status: 'published',
      tags: [tag],
    });

    try {
      await page.goto(`/blog?q=${encodeURIComponent(marker)}`);
      await page.getByRole('link', { name: `Filter by tag ${tag}` }).click();

      await expect(page).toHaveURL(
        (url) =>
          url.pathname === '/blog' &&
          url.searchParams.get('q') === marker &&
          url.searchParams.get('tag') === tag,
      );
      const active = page.getByRole('link', { name: `Clear tag ${tag}` });
      await expect(active).toHaveAttribute('aria-current', 'page');

      // Clicking the active tag resets the filter, keeping the keyword.
      await active.click();
      await expect(page).toHaveURL(
        (url) => url.pathname === '/blog' && !url.searchParams.has('tag'),
      );
      await expect(page.getByRole('link', { name: marker })).toBeVisible();
    } finally {
      await deletePost(request, post._id);
    }
  });

  test('paginates ten posts per page', async ({ page, api, request }) => {
    test.setTimeout(60_000);
    const tag = `paged${randomUUID().slice(0, 8)}`;
    const created: string[] = [];
    try {
      for (let i = 1; i <= 11; i += 1) {
        const post = await api.createPost({
          title: `Paged post ${String(i).padStart(2, '0')} ${tag}`,
          body: 'Paged body.',
          status: 'published',
          tags: [tag],
        });
        created.push(post._id);
      }

      await page.goto(`/blog?tag=${tag}`);
      await expect(page.locator('main ul > li')).toHaveCount(10);
      const pagination = page.getByRole('navigation', { name: 'Pagination' });
      await expect(pagination).toContainText('Page 1 of 2');

      await pagination.getByRole('link', { name: 'Next' }).click();
      await expect(page).toHaveURL(`/blog?tag=${tag}&page=2`);
      await expect(page.locator('main ul > li')).toHaveCount(1);
    } finally {
      for (const id of created) await deletePost(request, id);
    }
  });
});

test.describe('guest', () => {
  test.use({
    role: 'guest',
    // The login page redirect target checks the guest session.
    expectedNetworkErrors: [
      [
        { url: '/api/auth/me', status: 401 },
        { url: '/api/auth/refresh', status: 401 },
      ],
      { scope: 'test' },
    ],
  });

  test('Write a post sends a guest to login with next', async ({ page }) => {
    await page.goto('/blog');
    await page.getByRole('link', { name: 'Write a post' }).first().click();
    await expect(page).toHaveURL(/\/login\?next=%2Fblog%2Fnew/);
  });
});
