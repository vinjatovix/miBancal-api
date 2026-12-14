export const seeded = {
  email: 'seeded.grower@example.com',
  jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzZWVkZWQifQ.c2VlZGVkLXNpZ25hdHVyZQ',
  linkToken: 'seeded-link-token-4f9a',
  secret: 'seeded-s3cret-value',
  username: 'seededgrower',
  latitude: 42.6057,
  longitude: -8.6442
} as const;

export const deepFreeze = <T>(value: T): T => {
  if (value instanceof Object) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};
