// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { checkIsr, ISR_ROUTES, revalidateFromSource } from './check-isr.mjs';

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
    expect(
      checkIsr(
        paths,
        {
          routes: {},
          dynamicRoutes: { '/blog/[id]': { fallback: null } },
        },
        { '/blog/[id]': 'export const revalidate = 300;\n' },
      ),
    ).toEqual(['/authors/[id]', '/explore/[id]']);
  });

  it('still rejects a missing or non-positive source revalidate', () => {
    const dynamicRoutes = { '/blog/[id]': { fallback: null } };
    expect(() =>
      checkIsr(paths, { routes: {}, dynamicRoutes }, { '/blog/[id]': null }),
    ).toThrow('positive ISR interval');
    expect(() =>
      checkIsr(
        paths,
        { routes: {}, dynamicRoutes },
        { '/blog/[id]': 'export const revalidate = 0;\n' },
      ),
    ).toThrow('positive ISR interval');
    expect(() =>
      checkIsr(
        paths,
        { routes: {}, dynamicRoutes },
        { '/blog/[id]': 'export const dynamic = "force-static";\n' },
      ),
    ).toThrow('positive ISR interval');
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
});

describe('revalidateFromSource', () => {
  it('reads a positive numeric route segment config', () => {
    expect(revalidateFromSource('export const revalidate = 300;')).toBe(300);
    expect(
      revalidateFromSource('const x = 1;\nexport const revalidate = 60\n'),
    ).toBe(60);
  });

  it('ignores non-positive, missing or non-string values', () => {
    expect(
      revalidateFromSource('export const revalidate = 0;'),
    ).toBeUndefined();
    expect(
      revalidateFromSource('export const dynamic = "force-static";'),
    ).toBeUndefined();
    expect(revalidateFromSource(undefined)).toBeUndefined();
    expect(revalidateFromSource(null)).toBeUndefined();
  });

  it('ignores commented-out revalidate exports', () => {
    expect(
      revalidateFromSource(
        '// export const revalidate = 300;\nexport const revalidate = false;',
      ),
    ).toBeUndefined();
    expect(
      revalidateFromSource(
        '/* export const revalidate = 300; */\nexport const revalidate = false;',
      ),
    ).toBeUndefined();
    expect(
      revalidateFromSource(
        '/* export const revalidate = 300; */\nexport const revalidate = 60;',
      ),
    ).toBe(60);
  });
});
