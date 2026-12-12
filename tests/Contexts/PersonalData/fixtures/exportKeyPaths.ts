const TERMS_VERSION_PATH = 'account.termsAcceptance.version';

const keyPaths = (value: unknown, parent = ''): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap((item) => keyPaths(item, parent));
  }
  if (value === null || typeof value !== 'object') return [];

  return Object.entries(value).flatMap(([key, nested]) => {
    const path = parent === '' ? key : `${parent}.${key}`;

    return [path, ...keyPaths(nested, path)];
  });
};

export const pathsNamedOutsideTermsVersion = (
  value: unknown,
  keys: readonly string[]
): string[] =>
  keyPaths(value).filter(
    (path) =>
      path !== TERMS_VERSION_PATH && keys.includes(path.split('.').at(-1) ?? '')
  );
