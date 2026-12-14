import { inspect } from 'node:util';

import { reportRouteLoadFailure } from '../../../../src/apps/agroApi/routes/reportRouteLoadFailure.js';
import { REDACTED } from '../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import { seeded } from '../../../Contexts/shared/plugins/masking/__fixtures__/seededValues.js';

describe('route load failure report', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should write a masked error and rethrow the original one', () => {
    const written = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const failure = new TypeError(`cannot load ${seeded.email}`);

    expect(() => reportRouteLoadFailure('beds.routes.ts', failure)).toThrow(
      failure
    );

    expect((written.mock.calls[0]?.[1] as Error).message).toBe(
      `cannot load ${REDACTED}`
    );
    expect(inspect(written.mock.calls)).not.toContain(seeded.email);
  });
});
