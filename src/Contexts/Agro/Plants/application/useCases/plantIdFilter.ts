import type { PlantFilter } from '../../domain/entities/types/PlantFilter.js';

type IdFilter = PlantFilter['id'];

// One canonical list (lower case, distinct, sorted) so the response cache key,
// the bookmark intersection and the query agree for any order or repetition.
const normalizedIds = (ids: readonly string[]): string[] =>
  [...new Set(ids.map((id) => id.toLowerCase()))].sort((a, b) =>
    a.localeCompare(b)
  );

export const normalizeIdFilter = (filter: PlantFilter): PlantFilter => {
  const requested = filter.id;
  if (requested?.eq === undefined && requested?.in === undefined) {
    return filter;
  }

  const { eq, in: listed, ...rest } = requested;
  const ids = eq === undefined ? (listed ?? []) : [eq];

  return { ...filter, id: { ...rest, in: normalizedIds(ids) } };
};

const bookmarkedOnly = (
  clientIds: readonly string[] | undefined,
  bookmarkedIds: readonly string[]
): IdFilter => {
  if (clientIds === undefined) return { in: [...bookmarkedIds] };

  const bookmarked = new Set(bookmarkedIds.map((id) => id.toLowerCase()));

  return { in: clientIds.filter((id) => bookmarked.has(id.toLowerCase())) };
};

const notBookmarked = (
  clientIds: readonly string[] | undefined,
  bookmarkedIds: readonly string[]
): IdFilter => ({
  ...(clientIds !== undefined && { in: [...clientIds] }),
  nin: [...bookmarkedIds]
});

/** The `id` filter of a listing that may name plants and filter by bookmark. */
export const composeIdFilter = (
  clientIds: readonly string[] | undefined,
  bookmarked: boolean | undefined,
  bookmarkedIds: readonly string[]
): IdFilter => {
  if (bookmarked === true) return bookmarkedOnly(clientIds, bookmarkedIds);
  if (bookmarked === false) return notBookmarked(clientIds, bookmarkedIds);

  return clientIds === undefined ? undefined : { in: [...clientIds] };
};
