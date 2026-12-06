import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ISR_ROUTES = ['/blog/[id]', '/authors/[id]', '/explore/[id]'];

const requireFromHere = createRequire(import.meta.url);

/**
 * @param {unknown} value
 * @returns {value is number}
 */
function isPositiveFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * @param {unknown} tree
 * @returns {{ found: boolean, revalidate?: unknown }}
 */
function extractPageRevalidateFromLoaderTree(tree) {
  if (!Array.isArray(tree)) {
    return { found: false };
  }
  const [segment, parallelRoutes, modules] = tree;
  if (
    typeof segment === 'string' &&
    (segment === '__PAGE__' || segment.startsWith('__PAGE__?')) &&
    modules &&
    typeof modules === 'object' &&
    Array.isArray(modules.page) &&
    typeof modules.page[0] === 'function'
  ) {
    const pageModule = modules.page[0]();
    return {
      found: true,
      revalidate:
        pageModule &&
        typeof pageModule === 'object' &&
        'revalidate' in pageModule
          ? pageModule.revalidate
          : undefined,
    };
  }
  if (parallelRoutes && typeof parallelRoutes === 'object') {
    for (const child of Object.values(parallelRoutes)) {
      const result = extractPageRevalidateFromLoaderTree(child);
      if (result.found) {
        return result;
      }
    }
  }
  return { found: false };
}

/**
 * Reads the compiled route's `revalidate` export from Next.js 16's built
 * server module (`server/app-paths-manifest.json` -> `routeModule.userland.loaderTree`).
 *
 * @param {string} nextDir
 * @param {string} appPath
 * @returns {unknown}
 */
function readBuiltRouteRevalidate(nextDir, appPath) {
  const serverDir = resolve(nextDir, 'server');
  const appPathsManifestPath = resolve(serverDir, 'app-paths-manifest.json');
  if (!existsSync(appPathsManifestPath)) {
    return undefined;
  }

  const appPathsManifest = JSON.parse(
    readFileSync(appPathsManifestPath, 'utf8'),
  );
  const relativeModulePath = appPathsManifest?.[appPath];
  if (typeof relativeModulePath !== 'string' || !relativeModulePath) {
    return undefined;
  }

  const modulePath = resolve(serverDir, relativeModulePath);
  const rel = relative(serverDir, modulePath);
  if (!rel || rel.startsWith('..') || !existsSync(modulePath)) {
    return undefined;
  }

  if (!Reflect.get(globalThis, 'AsyncLocalStorage')) {
    Reflect.set(globalThis, 'AsyncLocalStorage', AsyncLocalStorage);
  }

  const mod = requireFromHere(modulePath);
  const loaderTree = mod?.routeModule?.userland?.loaderTree;
  return extractPageRevalidateFromLoaderTree(loaderTree).revalidate;
}

/**
 * @param {Record<string, string>} appRoutes
 * @param {{
 *   routes: Record<string, { srcRoute?: string | null, initialRevalidateSeconds: unknown }>,
 *   dynamicRoutes: Record<string, { fallback: string | null | false, fallbackRevalidate?: unknown }>
 * }} prerender
 * @param {{ nextDir?: string }} [options]
 */
export function checkIsr(appRoutes, prerender, options = {}) {
  const pending = [];
  const appEntries = Object.entries(appRoutes);
  for (const route of ISR_ROUTES) {
    const appEntry = appEntries.find(([, routePath]) => routePath === route);
    if (!appEntry) {
      pending.push(route);
      continue;
    }
    const dynamic = prerender.dynamicRoutes[route];
    if (!dynamic || ![null, 'blocking'].includes(dynamic.fallback)) {
      throw new Error(`${route} exists but is not an on-demand ISR route`);
    }

    const hasFallbackRevalidate =
      Object.prototype.hasOwnProperty.call(dynamic, 'fallbackRevalidate') &&
      dynamic.fallbackRevalidate !== undefined;
    const revalidate = hasFallbackRevalidate
      ? dynamic.fallbackRevalidate
      : options.nextDir
        ? readBuiltRouteRevalidate(options.nextDir, appEntry[0])
        : undefined;

    if (!isPositiveFiniteNumber(revalidate)) {
      throw new Error(
        `${route} needs a positive ISR interval for on-demand pages`,
      );
    }
    const generated = Object.values(prerender.routes).filter(
      (entry) => entry.srcRoute === route,
    );
    if (
      generated.some(
        (entry) => !isPositiveFiniteNumber(entry.initialRevalidateSeconds),
      )
    ) {
      throw new Error(
        `${route} has generated pages without a positive ISR interval`,
      );
    }
  }
  return pending;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const nextDir = resolve(process.argv[2] ?? '.next');
  const appRoutes = JSON.parse(
    await readFile(resolve(nextDir, 'app-path-routes-manifest.json'), 'utf8'),
  );
  const prerender = JSON.parse(
    await readFile(resolve(nextDir, 'prerender-manifest.json'), 'utf8'),
  );
  const pending = checkIsr(appRoutes, prerender, { nextDir });
  for (const route of ISR_ROUTES) {
    console.log(
      `${pending.includes(route) ? 'PENDING (page not built yet)' : 'PASS ISR'}: ${route}`,
    );
  }
}
