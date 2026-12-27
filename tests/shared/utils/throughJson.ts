/** `structuredClone` would keep the dates and the `undefined` that JSON drops. */
export const throughJson = (value: unknown): unknown => {
  const text = JSON.stringify(value);

  return JSON.parse(text) as unknown;
};
