// @vitest-environment node
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { checkIsr, ISR_ROUTES } from './check-isr.mjs';

const FIXTURE_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '__fixtures__/next16-blog-isr',
);

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

interface FixtureOptions {
  appPath?: string;
  moduleFile?: string;
  pageExports?: Record<string, unknown>;
  fallbackRevalidate?: unknown;
  omitDynamicRoute?: boolean;
}

function createNext16BuildFixture(options: FixtureOptions = {}) {
  const nextDir = mkdtempSync(join(tmpdir(), 'check-isr-next16-'));
  tempDirs.push(nextDir);
  cpSync(FIXTURE_DIR, nextDir, { recursive: true });

  const appPath = options.appPath ?? '/blog/[id]/page';
  const moduleFile = options.moduleFile ?? 'app/blog/[id]/page.js';

  const appRoutes: Record<string, string> = { [appPath]: '/blog/[id]' };
  writeFileSync(
    join(nextDir, 'app-path-routes-manifest.json'),
    JSON.stringify(appRoutes),
  );

  const prerender = JSON.parse(
    readFileSync(join(nextDir, 'prerender-manifest.json'), 'utf8'),
  ) as {
    routes: Record<
      string,
      { srcRoute?: string | null; initialRevalidateSeconds: number | false }
    >;
    dynamicRoutes: Record<
      string,
      { fallback: string | null | false; fallbackRevalidate?: unknown }
    >;
  };

  if (options.omitDynamicRoute) {
    delete prerender.dynamicRoutes['/blog/[id]'];
  } else if ('fallbackRevalidate' in options) {
    prerender.dynamicRoutes['/blog/[id]'].fallbackRevalidate =
      options.fallbackRevalidate;
  }

  writeFileSync(
    join(nextDir, 'server/app-paths-manifest.json'),
    JSON.stringify({ [appPath]: moduleFile }),
  );

  const modulePath = join(nextDir, 'server', moduleFile);
  mkdirSync(dirname(modulePath), { recursive: true });

  const pageExports = options.pageExports ?? { revalidate: 300 };
  const serializedEntries = Object.entries(pageExports)
    .map(([key, value]) => {
      if (typeof value === 'number' && Number.isNaN(value)) {
        return `${JSON.stringify(key)}: Number.NaN`;
      }
      return `${JSON.stringify(key)}: ${JSON.stringify(value)}`;
    })
    .join(', ');

  writeFileSync(
    modulePath,
    `module.exports = {
  routeModule: {
    userland: {
      loaderTree: [
        '',
        {
          children: [
            'blog',
            {
              children: [
                '[id]',
                {
                  children: [
                    '__PAGE__',
                    {},
                    {
                      page: [() => ({ ${serializedEntries} }), 'src/app/blog/[id]/page.tsx'],
                    },
                  ],
                },
                {},
              ],
            },
            {},
          ],
        },
        {},
      ],
    },
  },
};
`,
  );

  return { nextDir, appRoutes, prerender, modulePath };
}

describe('ISR build gate', () => {
  const paths = { '/blog/[id]/page': '/blog/[id]' };

  it('explicitly reports future page tickets as pending', () => {
    expect(checkIsr({}, { routes: {}, dynamicRoutes: {} })).toEqual(ISR_ROUTES);
  });

  it('rejects an implemented dynamic SSR page', () => {
    expect(() => checkIsr(paths, { routes: {}, dynamicRoutes: {} })).toThrow(
      'not an on-demand ISR',
    );
  });

  it('does not mistake implemented pages in route groups for pending pages', () => {
    expect(() =>
      checkIsr(
        { '/(public)/blog/[id]/page': '/blog/[id]' },
        { routes: {}, dynamicRoutes: {} },
      ),
    ).toThrow('not an on-demand ISR');
  });

  it('rejects a static-only page with no on-demand generation', () => {
    expect(() =>
      checkIsr(paths, {
        routes: {},
        dynamicRoutes: { '/blog/[id]': { fallback: false } },
      }),
    ).toThrow();
  });

  it('accepts on-demand ISR with no prebuilt IDs', () => {
    expect(
      checkIsr(paths, {
        routes: {},
        dynamicRoutes: {
          '/blog/[id]': { fallback: null, fallbackRevalidate: 60 },
        },
      }),
    ).toEqual(['/authors/[id]', '/explore/[id]']);
  });

  it('rejects on-demand static pages without positive revalidation', () => {
    expect(() =>
      checkIsr(paths, {
        routes: {},
        dynamicRoutes: { '/blog/[id]': { fallback: null } },
      }),
    ).toThrow('positive ISR interval');
  });

  it('accepts the route segment revalidate when the build has no PPR manifest value', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture();
    expect(checkIsr(appRoutes, prerender, { nextDir })).toEqual([
      '/authors/[id]',
      '/explore/[id]',
    ]);
  });

  it('still rejects a missing built module or non-positive route segment revalidate', () => {
    const missing = createNext16BuildFixture();
    rmSync(missing.modulePath);
    expect(() =>
      checkIsr(missing.appRoutes, missing.prerender, {
        nextDir: missing.nextDir,
      }),
    ).toThrow('positive ISR interval');
    for (const pageExports of [
      { revalidate: 0 },
      { dynamic: 'force-static' },
    ]) {
      const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
        pageExports,
      });
      expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
        'positive ISR interval',
      );
    }
  });

  it('rejects generated pages without positive revalidation', () => {
    expect(() =>
      checkIsr(paths, {
        routes: {
          '/blog/123': {
            srcRoute: '/blog/[id]',
            initialRevalidateSeconds: false,
          },
        },
        dynamicRoutes: {
          '/blog/[id]': { fallback: null, fallbackRevalidate: 60 },
        },
      }),
    ).toThrow('positive ISR interval');
  });

  it('accepts Next.js 16 on-demand ISR when fallbackRevalidate is omitted and built module exports positive revalidate', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
      pageExports: { revalidate: 300 },
    });
    expect(checkIsr(appRoutes, prerender, { nextDir })).toEqual([
      '/authors/[id]',
      '/explore/[id]',
    ]);
  });

  it('accepts Next.js 16 on-demand ISR in a route group when built module exports positive revalidate', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
      appPath: '/(public)/blog/[id]/page',
      moduleFile: 'app/(public)/blog/[id]/page.js',
      pageExports: { revalidate: 300 },
    });
    expect(checkIsr(appRoutes, prerender, { nextDir })).toEqual([
      '/authors/[id]',
      '/explore/[id]',
    ]);
  });

  it('still rejects when fallbackRevalidate is explicitly false even if built module exports revalidate', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
      fallbackRevalidate: false,
      pageExports: { revalidate: 300 },
    });
    expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
      'positive ISR interval',
    );
  });

  it('rejects a Next.js 16 dynamic route even when built module exists', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
      omitDynamicRoute: true,
      pageExports: { revalidate: 300 },
    });
    expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
      'not an on-demand ISR',
    );
  });

  it('rejects Next.js 16 built module with revalidate = false', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
      pageExports: { revalidate: false },
    });
    expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
      'positive ISR interval',
    );
  });

  it('rejects Next.js 16 built module with revalidate = 0', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
      pageExports: { revalidate: 0 },
    });
    expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
      'positive ISR interval',
    );
  });

  it('rejects Next.js 16 built module with negative revalidate', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
      pageExports: { revalidate: -60 },
    });
    expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
      'positive ISR interval',
    );
  });

  it('rejects Next.js 16 built module with revalidate = NaN', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
      pageExports: { revalidate: Number.NaN },
    });
    expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
      'positive ISR interval',
    );
  });

  it('rejects Next.js 16 built module with non-number revalidate', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
      pageExports: { revalidate: '300' },
    });
    expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
      'positive ISR interval',
    );
  });

  it('rejects Next.js 16 built module with missing revalidate export', () => {
    const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
      pageExports: {},
    });
    expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
      'positive ISR interval',
    );
  });
});

describe('compiled route segment config', () => {
  it('accepts positive numeric route segment configs', () => {
    for (const revalidate of [300, 60]) {
      const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
        pageExports: { revalidate },
      });
      expect(checkIsr(appRoutes, prerender, { nextDir })).toEqual([
        '/authors/[id]',
        '/explore/[id]',
      ]);
    }
  });

  it('rejects non-positive, missing or non-number configs', () => {
    for (const pageExports of [
      { revalidate: 0 },
      { dynamic: 'force-static' },
      { revalidate: undefined },
      { revalidate: null },
    ]) {
      const { nextDir, appRoutes, prerender } = createNext16BuildFixture({
        pageExports,
      });
      expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
        'positive ISR interval',
      );
    }
  });

  it('ignores commented-out revalidate exports', () => {
    for (const { comment, revalidate } of [
      { comment: '// export const revalidate = 300;', revalidate: false },
      { comment: '/* export const revalidate = 300; */', revalidate: false },
      { comment: '/* export const revalidate = 300; */', revalidate: 60 },
    ]) {
      const { nextDir, appRoutes, prerender, modulePath } =
        createNext16BuildFixture({ pageExports: { revalidate } });
      writeFileSync(
        modulePath,
        `${comment}\n${readFileSync(modulePath, 'utf8')}`,
      );
      if (revalidate === false) {
        expect(() => checkIsr(appRoutes, prerender, { nextDir })).toThrow(
          'positive ISR interval',
        );
      } else {
        expect(checkIsr(appRoutes, prerender, { nextDir })).toEqual([
          '/authors/[id]',
          '/explore/[id]',
        ]);
      }
    }
  });
});
