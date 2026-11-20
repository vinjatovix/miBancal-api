import type { CacheRepository } from './CacheRepository.js';

const activeLoadersByKey = new Map<string, Promise<unknown>>();

/**
 * Coalesces concurrent calls for the same key onto a single in-flight loader,
 * so only one upstream fetch runs per key at a time. Shared by `cacheAside`
 * and by callers (such as the forecast read-through) that need the same
 * single-flight guarantee while applying their own caching policy.
 */
export async function coalesce<T>(
  key: string,
  loader: () => Promise<T>
): Promise<T> {
  const existingLoader = activeLoadersByKey.get(key) as Promise<T> | undefined;
  if (existingLoader) {
    return existingLoader;
  }

  const loaderPromise = loader();
  activeLoadersByKey.set(key, loaderPromise);
  try {
    return await loaderPromise;
  } finally {
    activeLoadersByKey.delete(key);
  }
}

export async function cacheAside<T>(
  cache: CacheRepository,
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>
): Promise<T> {
  const cached = await cache.get<T>(key);
  if (cached !== null) {
    return cached;
  }

  return coalesce(key, () => loadAndStore(cache, key, ttlSeconds, loader));
}

const loadAndStore = async <T>(
  cache: CacheRepository,
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>
): Promise<T> => {
  const value = await loader();
  await cache.set(key, value, ttlSeconds);
  return value;
};
