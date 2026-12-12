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

export const rejectedArgumentErrorsOf = async (
  pending: Promise<unknown>
): Promise<Record<string, string>> => {
  const rejection = await pending.then(
    () => undefined,
    (error: unknown) => error
  );

  expect(rejection).toBeInstanceOf(InvalidArgumentException);
  return (rejection as InvalidArgumentException).errors ?? {};
};
