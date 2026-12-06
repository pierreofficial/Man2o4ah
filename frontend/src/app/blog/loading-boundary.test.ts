// @vitest-environment node
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const BLOG_DIR = fileURLToPath(new URL('.', import.meta.url));

describe('blog route boundaries', () => {
  it('scopes loading and error to the list route, not the whole /blog subtree', () => {
    expect(existsSync(join(BLOG_DIR, '(list)', 'loading.tsx'))).toBe(true);
    expect(existsSync(join(BLOG_DIR, '(list)', 'error.tsx'))).toBe(true);
    expect(existsSync(join(BLOG_DIR, 'loading.tsx'))).toBe(false);
    expect(existsSync(join(BLOG_DIR, 'error.tsx'))).toBe(false);
  });
});
