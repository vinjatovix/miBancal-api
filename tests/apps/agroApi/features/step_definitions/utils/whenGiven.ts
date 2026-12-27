/** Fields that a cell of a table adds; an empty cell adds none. */
export const whenGiven = <T extends object>(
  cell: string | undefined,
  fieldsOf: (cell: string) => T
): Partial<T> => (cell ? fieldsOf(cell) : {});
