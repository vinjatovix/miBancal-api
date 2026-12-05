// Sort keys of the plant listing and the paths they order by. Shared by the
// write and read repositories so both sort the same way. `id` is not public:
// the read repository appends it as the tie-break of every order.
export const PLANT_SORT_FIELDS: Readonly<Record<string, string>> = {
  name: 'identity.name.primary',
  scientificName: 'identity.scientificName',
  id: '_id'
};

export const toPlantSortField = (key: string): string =>
  PLANT_SORT_FIELDS[key] ?? key;
