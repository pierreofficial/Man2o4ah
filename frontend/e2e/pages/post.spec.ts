import type { Schemas } from '../../src/lib/api/types';
import { accounts } from '../support/accounts';
import { expect, test } from '../support/fixtures';

const OMAR_ACCOUNT = { email: 'omar@example.com', password: 'Demo12345' };
const APP_BASE = 'http://localhost:3000';
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

const GUEST_AUTH_ERRORS = [
  { url: '/api/auth/me', method: 'GET' as const, status: 401, required: true },
  {
    url: '/api/auth/refresh',
    method: 'POST' as const,
    status: 401,
    required: true,
  },
];

type ApiClient = {
  post: <T>(path: string, body?: unknown) => Promise<T>;
  patch: <T>(path: string, body?: unknown) => Promise<T>;
  del: (path: string) => Promise<void>;
  uploadPostImage: (
    postId: string,
  ) => Promise<Schemas['PostImageResponseDto']>;
};

async function loginApiClient(
  email: string,
  password: string,
): Promise<ApiClient> {
  const loginRes = await fetch(`${APP_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  expect(loginRes.status, await loginRes.text()).toBe(200);
  const cookies = loginRes.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');

  const requestJson = async <T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> => {
    const res = await fetch(`${APP_BASE}/api${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        cookie: cookies,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    expect(res.ok, `${method} ${path}: ${res.status} ${text}`).toBeTruthy();
    return text ? (JSON.parse(text) as T) : (undefined as T);
  };

  return {
    post: <T>(path: string, body?: unknown) =>
      requestJson<T>('POST', path, body),
    patch: <T>(path: string, body?: unknown) =>
      requestJson<T>('PATCH', path, body),
    del: async (path: string) => {
      await requestJson<void>('DELETE', path);
    },
    uploadPostImage: async (postId: string) => {
      const form = new FormData();
      form.append(
        'file',
        new Blob([TINY_PNG], { type: 'image/png' }),
        'photo.png',
      );
      const res = await fetch(`${APP_BASE}/api/posts/${postId}/images`, {
        method: 'POST',
        headers: { cookie: cookies },
        body: form,
      });
      const text = await res.text();
      expect(res.ok, `POST /posts/${postId}/images: ${text}`).toBeTruthy();
      return JSON.parse(text) as Schemas['PostImageResponseDto'];
    },
  };
}

async function deletePostSafe(client: ApiClient, postId: string) {
  try {
    await client.del(`/posts/${postId}`);
  } catch {
    // Post may already have been deleted by the test.
  }
}

test.describe('public post page (FE-09) — guest & rendering', () => {
  test.use({
    role: 'guest',
    expectedNetworkErrors: [GUEST_AUTH_ERRORS, { scope: 'test' }],
  });

  test('renders title, author link, date, plain-text body, images, tags, and server HTML before hydration', async ({
    page,
    request,
  }) => {
    const sara = await loginApiClient(
      accounts.user.email,
      accounts.user.password,
    );
    const title = `Siwa Oasis ${crypto.randomUUID()}`;
    const body = 'First paragraph line.\n\nSecond paragraph line.';
    const post = await sara.post<Schemas['PostResponseDto']>('/posts', {
      title,
      body,
      tags: ['egypt', 'siwa'],
      status: 'draft',
    });

    try {
      await sara.uploadPostImage(post._id);
      await sara.patch(`/posts/${post._id}`, { status: 'published' });

      const htmlRes = await request.get(`/blog/${post._id}`);
      expect(htmlRes.status()).toBe(200);
      const html = await htmlRes.text();
      expect(html).toContain(title);
      expect(html).toContain('First paragraph line.');
      expect(html).not.toContain('Log in to comment');

      await page.goto(`/blog/${post._id}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(page.getByRole('link', { name: 'Sara' })).toHaveAttribute(
        'href',
        `/authors/${post.authorId}`,
      );
      await expect(page.locator('article time')).toBeVisible();
      await expect(page.locator('article')).toContainText(
        'First paragraph line.',
      );
      await expect(page.locator('article')).toContainText(
        'Second paragraph line.',
      );

      await expect(
        page.getByRole('button', {
          name: `Open image 1 of 1: Image 1 of 1 for ${title}`,
        }),
      ).toBeVisible();

      await expect(page.getByRole('link', { name: '#egypt' })).toHaveAttribute(
        'href',
        '/blog?tag=egypt',
      );
      await expect(page.getByRole('link', { name: '#siwa' })).toHaveAttribute(
        'href',
        '/blog?tag=siwa',
      );
      await expect(
        page.getByRole('link', { name: 'Log in to comment' }),
      ).toHaveAttribute(
        'href',
        `/login?next=${encodeURIComponent(`/blog/${post._id}`)}`,
      );
    } finally {
      await deletePostSafe(sara, post._id);
    }
  });

  test('renders a post with no images and no tags cleanly', async ({ page }) => {
    const sara = await loginApiClient(
      accounts.user.email,
      accounts.user.password,
    );
    const title = `Minimal Post ${crypto.randomUUID()}`;
    const post = await sara.post<Schemas['PostResponseDto']>('/posts', {
      title,
      body: 'Plain body without attachments.',
      tags: [],
      status: 'published',
    });

    try {
      await page.goto(`/blog/${post._id}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(
        page.getByRole('list', { name: `Photos for ${title}` }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('list', { name: 'Post tags' }),
      ).toHaveCount(0);
    } finally {
      await deletePostSafe(sara, post._id);
    }
  });

  test('renders HTML/script in body and comments as plain text without XSS execution', async ({
    page,
  }) => {
    const sara = await loginApiClient(
      accounts.user.email,
      accounts.user.password,
    );
    const xssPayload =
      '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
    const post = await sara.post<Schemas['PostResponseDto']>('/posts', {
      title: `Safe Text ${crypto.randomUUID()}`,
      body: `Post payload: ${xssPayload}`,
      status: 'published',
    });

    try {
      await sara.post<Schemas['CommentResponseDto']>(
        `/posts/${post._id}/comments`,
        { body: `Comment payload: ${xssPayload}` },
      );

      await page.goto(`/blog/${post._id}`);
      await expect(page.locator('article')).toContainText(xssPayload);
      await expect(page.locator('main')).toContainText(
        `Comment payload: ${xssPayload}`,
      );
      await expect(page.locator('article img[src="x"]')).toHaveCount(0);
      const xssFlag = await page.evaluate(
        () => (window as { __xss?: unknown }).__xss,
      );
      expect(xssFlag).toBeUndefined();
    } finally {
      await deletePostSafe(sara, post._id);
    }
  });

  test('handles long unbroken text without horizontal overflow at 375px', async ({
    page,
  }) => {
    const sara = await loginApiClient(
      accounts.user.email,
      accounts.user.password,
    );
    const longToken = 'W'.repeat(110);
    const post = await sara.post<Schemas['PostResponseDto']>('/posts', {
      title: longToken,
      body: `${longToken}${longToken}`,
      tags: ['egypt'],
      status: 'published',
    });

    try {
      await sara.post<Schemas['CommentResponseDto']>(
        `/posts/${post._id}/comments`,
        { body: `${longToken}comment` },
      );

      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`/blog/${post._id}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        longToken,
      );
      await expect(page.locator('main')).toContainText(`${longToken}comment`);
      const hasOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(hasOverflow).toBe(false);
    } finally {
      await deletePostSafe(sara, post._id);
    }
  });

  test('guest clicking Like lands on /login with next and returns to post after sign in', async ({
    page,
  }) => {
    const omar = await loginApiClient(
      OMAR_ACCOUNT.email,
      OMAR_ACCOUNT.password,
    );
    const title = `Login Redirect ${crypto.randomUUID()}`;
    const post = await omar.post<Schemas['PostResponseDto']>('/posts', {
      title,
      body: 'Body for guest redirect check.',
      status: 'published',
    });

    try {
      await page.goto(`/blog/${post._id}`);
      await page.getByRole('link', { name: 'Like post (0)' }).click();
      await expect(page).toHaveURL(
        `/login?next=${encodeURIComponent(`/blog/${post._id}`)}`,
      );

      await page.getByLabel('Email', { exact: true }).fill(accounts.user.email);
      await page
        .getByLabel('Password', { exact: true })
        .fill(accounts.user.password);
      await page.getByRole('button', { name: 'Log in' }).click();

      await expect(page).toHaveURL(`/blog/${post._id}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(
        page.getByRole('button', { name: 'Like post (0)' }),
      ).toBeVisible();
    } finally {
      await deletePostSafe(omar, post._id);
    }
  });
});

test.describe('post 404 routes (FE-09)', () => {
  test.use({ role: 'guest' });

  test.describe('malformed id returns 404 without backend request', () => {
    test.use({
      expectedNetworkErrors: [
        {
          url: '/blog/not-a-valid-id',
          method: 'GET',
          status: 404,
          required: true,
        },
      ],
    });

    test('returns HTTP 404 for malformed id', async ({ page }) => {
      let backendCalled = false;
      await page.route('**/api/posts/**', async (route) => {
        backendCalled = true;
        await route.continue();
      });

      const response = await page.goto('/blog/not-a-valid-id');
      expect(response?.status()).toBe(404);
      expect(backendCalled).toBe(false);
    });
  });

  test.describe('draft and hidden posts return 404', () => {
    test.use({
      expectedNetworkErrors: [
        {
          url: /^\/blog\/[a-f0-9]{24}$/,
          method: 'GET',
          status: 404,
          required: true,
        },
      ],
    });

    test('returns HTTP 404 for a draft post', async ({ page }) => {
      const sara = await loginApiClient(
        accounts.user.email,
        accounts.user.password,
      );
      const draft = await sara.post<Schemas['PostResponseDto']>('/posts', {
        title: `Draft ${crypto.randomUUID()}`,
        body: 'Unpublished draft body.',
        status: 'draft',
      });

      try {
        const response = await page.goto(`/blog/${draft._id}`);
        expect(response?.status()).toBe(404);
      } finally {
        await deletePostSafe(sara, draft._id);
      }
    });

    test('returns HTTP 404 for a hidden post', async ({ page }) => {
      const sara = await loginApiClient(
        accounts.user.email,
        accounts.user.password,
      );
      const admin = await loginApiClient(
        accounts.admin.email,
        accounts.admin.password,
      );
      const post = await sara.post<Schemas['PostResponseDto']>('/posts', {
        title: `Hidden ${crypto.randomUUID()}`,
        body: 'Will be hidden by admin.',
        status: 'published',
      });

      try {
        await admin.patch(`/admin/content/post/${post._id}/hide`);
        const response = await page.goto(`/blog/${post._id}`);
        expect(response?.status()).toBe(404);
      } finally {
        await deletePostSafe(sara, post._id);
      }
    });
  });
});

test.describe('signed-in user interactions on post page (FE-09)', () => {
  test.use({ role: 'user' });

  test('likes, unlikes, and sends one request on double-click', async ({
    page,
  }) => {
    const omar = await loginApiClient(
      OMAR_ACCOUNT.email,
      OMAR_ACCOUNT.password,
    );
    const post = await omar.post<Schemas['PostResponseDto']>('/posts', {
      title: `Like Flow ${crypto.randomUUID()}`,
      body: 'Body for like test.',
      status: 'published',
    });

    try {
      await page.goto(`/blog/${post._id}`);
      const likeBtn = page.getByRole('button', { name: 'Like post (0)' });
      await expect(likeBtn).toHaveAttribute('aria-pressed', 'false');

      let likePostCalls = 0;
      await page.route(`**/api/posts/${post._id}/like`, async (route) => {
        if (route.request().method() === 'POST') {
          likePostCalls += 1;
          await new Promise((r) => setTimeout(r, 150));
        }
        await route.continue();
      });

      await likeBtn.dblclick();
      await expect(
        page.getByRole('button', { name: 'Unlike post (1)' }),
      ).toHaveAttribute('aria-pressed', 'true');
      expect(likePostCalls).toBe(1);

      await page.getByRole('button', { name: 'Unlike post (1)' }).click();
      await expect(
        page.getByRole('button', { name: 'Like post (0)' }),
      ).toHaveAttribute('aria-pressed', 'false');
    } finally {
      await deletePostSafe(omar, post._id);
    }
  });

  test.describe('failing like rolls back with error toast', () => {
    test.use({
      expectedNetworkErrors: [
        {
          url: /^\/api\/posts\/[a-f0-9]{24}\/like$/,
          method: 'POST',
          status: 500,
          required: true,
        },
      ],
    });

    test('rolls back like count and shows toast on 500', async ({ page }) => {
      const omar = await loginApiClient(
        OMAR_ACCOUNT.email,
        OMAR_ACCOUNT.password,
      );
      const post = await omar.post<Schemas['PostResponseDto']>('/posts', {
        title: `Like Error ${crypto.randomUUID()}`,
        body: 'Body for like failure.',
        status: 'published',
      });

      try {
        await page.goto(`/blog/${post._id}`);
        await page.route(`**/api/posts/${post._id}/like`, async (route) => {
          if (route.request().method() === 'POST') {
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({
                code: 'INTERNAL_ERROR',
                message: 'Could not save like',
              }),
            });
            return;
          }
          await route.continue();
        });

        await page.getByRole('button', { name: 'Like post (0)' }).click();
        await expect(page.getByText('Could not save like')).toBeVisible();
        await expect(
          page.getByRole('button', { name: 'Like post (0)' }),
        ).toHaveAttribute('aria-pressed', 'false');
      } finally {
        await deletePostSafe(omar, post._id);
      }
    });
  });

  test('loads comments separately with skeleton while post is visible, and paginates oldest-first', async ({
    page,
  }) => {
    const omar = await loginApiClient(
      OMAR_ACCOUNT.email,
      OMAR_ACCOUNT.password,
    );
    const title = `Paged Comments ${crypto.randomUUID()}`;
    const post = await omar.post<Schemas['PostResponseDto']>('/posts', {
      title,
      body: 'Post visible immediately.',
      status: 'published',
    });

    try {
      for (let i = 1; i <= 11; i += 1) {
        await omar.post<Schemas['CommentResponseDto']>(
          `/posts/${post._id}/comments`,
          { body: `Sequential comment ${i}` },
        );
      }

      let delayed = false;
      await page.route(
        `**/api/posts/${post._id}/comments**`,
        async (route) => {
          if (!delayed) {
            delayed = true;
            await new Promise((r) => setTimeout(r, 450));
          }
          await route.continue();
        },
      );

      await page.goto(`/blog/${post._id}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(page.getByLabel('Loading comments')).toBeVisible();

      await expect(
        page.getByRole('heading', { name: 'Comments (11)' }),
      ).toBeVisible();
      await expect(page.getByText('Page 1 of 2')).toBeVisible();
      await expect(page.getByText('Sequential comment 1', { exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Next' }).click();
      await expect(page.getByText('Page 2 of 2')).toBeVisible();
      await expect(
        page.getByText('Sequential comment 11', { exact: true }),
      ).toBeVisible();
    } finally {
      await deletePostSafe(omar, post._id);
    }
  });

  test.describe('comments error state and Try again', () => {
    test.use({
      expectedNetworkErrors: [
        {
          url: /^\/api\/posts\/[a-f0-9]{24}\/comments$/,
          method: 'GET',
          status: 500,
          required: true,
        },
      ],
    });

    test('shows error banner on comments load failure and recovers on Try again', async ({
      page,
    }) => {
      const omar = await loginApiClient(
        OMAR_ACCOUNT.email,
        OMAR_ACCOUNT.password,
      );
      const post = await omar.post<Schemas['PostResponseDto']>('/posts', {
        title: `Comments Error ${crypto.randomUUID()}`,
        body: 'Post remains visible when comments fail.',
        status: 'published',
      });

      try {
        await omar.post<Schemas['CommentResponseDto']>(
          `/posts/${post._id}/comments`,
          { body: 'Recovered comment text' },
        );

        let failedOnce = false;
        await page.route(
          `**/api/posts/${post._id}/comments**`,
          async (route) => {
            if (!failedOnce) {
              failedOnce = true;
              await route.fulfill({
                status: 500,
                contentType: 'application/json',
                body: JSON.stringify({
                  code: 'INTERNAL_ERROR',
                  message: 'Comments temporarily unavailable',
                }),
              });
              return;
            }
            await route.continue();
          },
        );

        await page.goto(`/blog/${post._id}`);
        await expect(
          page.getByText('Comments temporarily unavailable'),
        ).toBeVisible();

        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(page.getByText('Recovered comment text')).toBeVisible();
      } finally {
        await deletePostSafe(omar, post._id);
      }
    });
  });

  test('adds, validates, edits, and deletes own comment, and hides Edit/Delete on others', async ({
    page,
  }) => {
    const omar = await loginApiClient(
      OMAR_ACCOUNT.email,
      OMAR_ACCOUNT.password,
    );
    const post = await omar.post<Schemas['PostResponseDto']>('/posts', {
      title: `Comment CRUD ${crypto.randomUUID()}`,
      body: 'Body for comment CRUD.',
      status: 'published',
    });

    try {
      await omar.post<Schemas['CommentResponseDto']>(
        `/posts/${post._id}/comments`,
        { body: 'Omar original comment' },
      );

      await page.goto(`/blog/${post._id}`);
      await expect(page.getByText('Omar original comment')).toBeVisible();
      const omarItem = page
        .locator('main ul > li')
        .filter({ hasText: 'Omar original comment' });
      await expect(omarItem.getByRole('button', { name: 'Edit' })).toHaveCount(
        0,
      );
      await expect(
        omarItem.getByRole('button', { name: 'Delete' }),
      ).toHaveCount(0);

      const commentInput = page.getByLabel('Add a comment');
      const submitBtn = page.getByRole('button', { name: 'Post comment' });

      await submitBtn.click();
      await expect(page.getByText('Enter a comment.')).toBeVisible();

      await commentInput.fill('a'.repeat(501));
      await submitBtn.click();
      await expect(
        page.getByText('Comment must be 500 characters or fewer.'),
      ).toBeVisible();

      await commentInput.fill('Sara first comment');
      await submitBtn.click();
      await expect(
        page.getByRole('heading', { name: 'Comments (2)' }),
      ).toBeVisible();
      const saraItem = page
        .locator('main ul > li')
        .filter({ hasText: 'Sara first comment' });
      await expect(saraItem).toBeVisible();

      // Edit own comment -> focus returns to Edit button
      await saraItem.getByRole('button', { name: 'Edit' }).click();
      await page.getByLabel('Edit comment').fill('Sara edited comment');
      await page.getByRole('button', { name: 'Save' }).click();

      const editedItem = page
        .locator('main ul > li')
        .filter({ hasText: 'Sara edited comment' });
      await expect(editedItem).toBeVisible();
      await expect(
        editedItem.getByRole('button', { name: 'Edit' }),
      ).toBeFocused();

      // Cancel delete keeps comment; confirm deletes once and focuses heading
      await editedItem.getByRole('button', { name: 'Delete' }).click();
      await page
        .getByRole('dialog', { name: 'Delete comment?' })
        .getByRole('button', { name: 'Cancel' })
        .click();
      await expect(editedItem).toBeVisible();

      let deleteCalls = 0;
      await page.route('**/api/comments/*', async (route) => {
        if (route.request().method() === 'DELETE') {
          deleteCalls += 1;
          await new Promise((r) => setTimeout(r, 100));
        }
        await route.continue();
      });

      await editedItem.getByRole('button', { name: 'Delete' }).click();
      await page
        .getByRole('dialog', { name: 'Delete comment?' })
        .getByRole('button', { name: 'Delete comment' })
        .dblclick();

      expect(deleteCalls).toBe(1);
      await expect(page.getByText('Sara edited comment')).toHaveCount(0);
      await expect(
        page.getByRole('heading', { name: 'Comments (1)' }),
      ).toBeFocused();
    } finally {
      await deletePostSafe(omar, post._id);
    }
  });

  test('reports a comment and the post via FE-67 ReportButton', async ({
    page,
  }) => {
    const omar = await loginApiClient(
      OMAR_ACCOUNT.email,
      OMAR_ACCOUNT.password,
    );
    const post = await omar.post<Schemas['PostResponseDto']>('/posts', {
      title: `Report Flow ${crypto.randomUUID()}`,
      body: 'Body to report.',
      status: 'published',
    });

    try {
      const comment = await omar.post<Schemas['CommentResponseDto']>(
        `/posts/${post._id}/comments`,
        { body: 'Comment to report' },
      );

      const reportBodies: Array<{
        targetType: string;
        targetId: string;
        reason: string;
      }> = [];
      await page.route('**/api/reports', async (route) => {
        if (route.request().method() === 'POST') {
          reportBodies.push(
            route.request().postDataJSON() as {
              targetType: string;
              targetId: string;
              reason: string;
            },
          );
        }
        await route.continue();
      });

      await page.goto(`/blog/${post._id}`);

      await page.getByRole('button', { name: 'Report comment' }).click();
      await page.getByLabel('Reason').fill('Spam comment');
      await page.getByRole('button', { name: 'Submit report' }).click();
      await expect(
        page.getByRole('button', { name: 'Reported comment' }),
      ).toHaveText('Reported');

      await page.getByRole('button', { name: 'Report post' }).click();
      await page.getByLabel('Reason').fill('Misleading post');
      await page.getByRole('button', { name: 'Submit report' }).click();
      await expect(
        page.getByRole('button', { name: 'Reported post' }),
      ).toHaveText('Reported');

      expect(reportBodies).toEqual([
        {
          targetType: 'comment',
          targetId: comment._id,
          reason: 'Spam comment',
        },
        {
          targetType: 'post',
          targetId: post._id,
          reason: 'Misleading post',
        },
      ]);
    } finally {
      await deletePostSafe(omar, post._id);
    }
  });

  test('shows Edit and Delete only to author, and hides Admin controls for normal user', async ({
    page,
  }) => {
    const sara = await loginApiClient(
      accounts.user.email,
      accounts.user.password,
    );
    const omar = await loginApiClient(
      OMAR_ACCOUNT.email,
      OMAR_ACCOUNT.password,
    );

    const ownPost = await sara.post<Schemas['PostResponseDto']>('/posts', {
      title: `Author View ${crypto.randomUUID()}`,
      body: 'Own post body.',
      status: 'published',
    });
    const otherPost = await omar.post<Schemas['PostResponseDto']>('/posts', {
      title: `Other View ${crypto.randomUUID()}`,
      body: 'Other author post body.',
      status: 'published',
    });

    try {
      await page.goto(`/blog/${ownPost._id}`);
      await expect(page.getByRole('link', { name: 'Edit' })).toHaveAttribute(
        'href',
        `/blog/${ownPost._id}/edit`,
      );
      await expect(page.getByRole('button', { name: 'Delete' })).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Hide post' }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: 'Delete post' }),
      ).toHaveCount(0);

      await page.goto(`/blog/${otherPost._id}`);
      await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
    } finally {
      await deletePostSafe(sara, ownPost._id);
      await deletePostSafe(omar, otherPost._id);
    }
  });

  test('author deletes post cleanly with single DELETE and Server Action call', async ({
    page,
  }) => {
    const sara = await loginApiClient(
      accounts.user.email,
      accounts.user.password,
    );
    const post = await sara.post<Schemas['PostResponseDto']>('/posts', {
      title: `Author Delete ${crypto.randomUUID()}`,
      body: 'Body to delete.',
      status: 'published',
    });

    try {
      let deleteCalls = 0;
      let revalidationCalls = 0;
      await page.route(`**/api/posts/${post._id}`, async (route) => {
        if (route.request().method() === 'DELETE') {
          deleteCalls += 1;
          await new Promise((r) => setTimeout(r, 120));
        }
        await route.continue();
      });
      await page.route(`**/blog/${post._id}`, async (route) => {
        if (
          route.request().method() === 'POST' &&
          Boolean(route.request().headers()['next-action'])
        ) {
          revalidationCalls += 1;
        }
        await route.continue();
      });

      await page.goto(`/blog/${post._id}`);
      await page.getByRole('button', { name: 'Delete' }).click();
      await page
        .getByRole('dialog', { name: 'Delete post?' })
        .getByRole('button', { name: 'Delete post' })
        .dblclick();

      await expect(page).toHaveURL('/blog/mine');
      expect(deleteCalls).toBe(1);
      expect(revalidationCalls).toBe(1);
    } finally {
      await deletePostSafe(sara, post._id);
    }
  });

  test.describe('author delete revalidation failure and retry', () => {
    test.use({
      expectedNetworkErrors: [
        {
          url: /^\/blog\/[a-f0-9]{24}$/,
          method: 'POST',
          status: 500,
          required: true,
        },
      ],
    });

    test('shows warning and Retry refresh on revalidation failure without repeating DELETE', async ({
      page,
    }) => {
      const sara = await loginApiClient(
        accounts.user.email,
        accounts.user.password,
      );
      const post = await sara.post<Schemas['PostResponseDto']>('/posts', {
        title: `Retry Revalidate ${crypto.randomUUID()}`,
        body: 'Body for retry refresh.',
        status: 'published',
      });

      try {
        let deleteCalls = 0;
        let actionCalls = 0;
        await page.route(`**/api/posts/${post._id}`, async (route) => {
          if (route.request().method() === 'DELETE') {
            deleteCalls += 1;
          }
          await route.continue();
        });
        await page.route(`**/blog/${post._id}`, async (route) => {
          if (
            route.request().method() === 'POST' &&
            Boolean(route.request().headers()['next-action'])
          ) {
            actionCalls += 1;
            if (actionCalls === 1) {
              await route.fulfill({
                status: 500,
                contentType: 'text/plain',
                body: 'Mock revalidation failure',
              });
              return;
            }
          }
          await route.continue();
        });

        await page.goto(`/blog/${post._id}`);
        await page.getByRole('button', { name: 'Delete' }).click();
        await page
          .getByRole('dialog', { name: 'Delete post?' })
          .getByRole('button', { name: 'Delete post' })
          .click();

        await expect(
          page
            .getByRole('alert')
            .filter({ hasText: 'Post deleted, but this public page' }),
        ).toBeVisible();
        expect(deleteCalls).toBe(1);
        expect(actionCalls).toBe(1);

        await page.getByRole('button', { name: 'Retry refresh' }).click();
        await expect(page).toHaveURL('/blog/mine');
        expect(deleteCalls).toBe(1);
        expect(actionCalls).toBe(2);
      } finally {
        await deletePostSafe(sara, post._id);
      }
    });
  });
});

test.describe('admin moderation controls on post page (FE-09)', () => {
  test.use({ role: 'admin' });

  test('admin sees Hide and Delete controls on the post', async ({ page }) => {
    const omar = await loginApiClient(
      OMAR_ACCOUNT.email,
      OMAR_ACCOUNT.password,
    );
    const post = await omar.post<Schemas['PostResponseDto']>('/posts', {
      title: `Admin View ${crypto.randomUUID()}`,
      body: 'Body moderated by admin.',
      status: 'published',
    });

    try {
      await page.goto(`/blog/${post._id}`);
      await expect(
        page.getByRole('button', { name: 'Hide post' }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Delete post' }),
      ).toBeVisible();
    } finally {
      await deletePostSafe(omar, post._id);
    }
  });
});
