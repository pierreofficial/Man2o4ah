import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ISR_ROUTES = ['/blog/[id]', '/authors/[id]', '/explore/[id]'];

/**
 * Drops JavaScript comments so a commented-out export is never mistaken for
 * the active route segment config. `//` after a colon (URLs) is kept.
 * @param {string} source
 */
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/**
 * The positive `revalidate` a page source exports, or undefined.
 * Route segment config is the project's caching model (frontend.md §1, §6).
 * @param {string | null | undefined} source
 * @returns {number | undefined}
 */
export function revalidateFromSource(source) {
  if (typeof source !== 'string') return undefined;
  const match = stripComments(source).match(
    /export\s+const\s+revalidate\s*=\s*(\d+)/,
  );
  if (!match) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * @param {Record<string, string>} appRoutes
 * @param {{
 *   routes: Record<string, { srcRoute?: string | null, initialRevalidateSeconds: number | false }>,
 *   dynamicRoutes: Record<string, { fallback: string | null | false, fallbackRevalidate?: number | false }>
 * }} prerender
 * @param {Record<string, string | null>} [pageSources] Page source by route, for
 *   builds without PPR: the prerender manifest only records `fallbackRevalidate`
 *   when PPR is enabled, so the route segment config is checked instead.
 */
export function checkIsr(appRoutes, prerender, pageSources = {}) {
  const pending = [];
  for (const route of ISR_ROUTES) {
    if (!Object.values(appRoutes).includes(route)) {
      pending.push(route);
      continue;
    }
    const dynamic = prerender.dynamicRoutes[route];
    if (!dynamic || ![null, 'blocking'].includes(dynamic.fallback)) {
      throw new Error(`${route} exists but is not an on-demand ISR route`);
    }
    const fallbackRevalidate =
      dynamic.fallbackRevalidate ?? revalidateFromSource(pageSources[route]);
    if (
      typeof fallbackRevalidate !== 'number' ||
      !Number.isFinite(fallbackRevalidate) ||
      fallbackRevalidate <= 0
    ) {
      throw new Error(
        `${route} needs a positive ISR interval for on-demand pages`,
      );
    }
    const generated = Object.values(prerender.routes).filter(
      (entry) => entry.srcRoute === route,
    );
    if (
      generated.some(
        (entry) =>
          typeof entry.initialRevalidateSeconds !== 'number' ||
          !Number.isFinite(entry.initialRevalidateSeconds) ||
          entry.initialRevalidateSeconds <= 0,
      )
    ) {
      throw new Error(
        `${route} has generated pages without a positive ISR interval`,
      );
    }
  }
  return pending;
}

/** `src/app/.../page.tsx` for a route, dropping route-group folders. */
function pageSourcePath(appRoutes, route) {
  const entry = Object.entries(appRoutes).find(([, value]) => value === route);
  if (!entry) return null;
  const appPath = entry[0]
    .split('/')
    .filter((segment) => !/^\(.*\)$/.test(segment))
    .join('/');
  return resolve('src/app', appPath.replace(/^\//, '') + '.tsx');
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const appRoutes = JSON.parse(
    await readFile('.next/app-path-routes-manifest.json', 'utf8'),
  );
  const prerender = JSON.parse(
    await readFile('.next/prerender-manifest.json', 'utf8'),
  );
  const pageSources = {};
  for (const route of ISR_ROUTES) {
    const path = pageSourcePath(appRoutes, route);
    if (!path) continue;
    try {
      pageSources[route] = await readFile(path, 'utf8');
    } catch {
      pageSources[route] = null;
    }
  }
  const pending = checkIsr(appRoutes, prerender, pageSources);
  for (const route of ISR_ROUTES) {
    console.log(
      `${pending.includes(route) ? 'PENDING (page not built yet)' : 'PASS ISR'}: ${route}`,
    );
  }
}
