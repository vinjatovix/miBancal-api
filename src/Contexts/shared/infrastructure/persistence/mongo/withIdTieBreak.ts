import type { SortOptions } from '../../../../../shared/domain/query/interfaces/SortOptions.js';

/**
 * Ends every order with `id` (unique), so equal sort keys never let pages
 * fetched in parallel repeat or skip a document.
 */
export const withIdTieBreak = (
  sort: SortOptions | undefined,
  fallback: SortOptions
): SortOptions => {
  if (sort === undefined || Object.keys(sort).length === 0) return fallback;
  if (sort.id !== undefined) return sort;

  return { ...sort, id: 'asc' };
};
