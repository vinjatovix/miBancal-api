import { InvalidArgumentException } from '../../../../src/Contexts/shared/domain/errors/index.js';

export const invalidArgumentErrorsOf = (
  run: () => unknown
): Record<string, string> => {
  let rejection: unknown;
  try {
    run();
  } catch (error) {
    rejection = error;
  }

  expect(rejection).toBeInstanceOf(InvalidArgumentException);
  return (rejection as InvalidArgumentException).errors ?? {};
};
