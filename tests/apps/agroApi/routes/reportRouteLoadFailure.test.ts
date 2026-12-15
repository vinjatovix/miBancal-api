import { reportRouteLoadFailure } from '../../../../src/apps/agroApi/routes/reportRouteLoadFailure.js';
import { fakeLogger } from '../../../Contexts/shared/infrastructure/mailer/fakeLogger.js';

describe('route load failure report', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should log the failure with the file and rethrow the original error', () => {
    const logger = fakeLogger();
    const failure = new TypeError('cannot load');

    expect(() =>
      reportRouteLoadFailure(logger, 'beds.routes.ts', failure)
    ).toThrow(failure);

    expect(logger.error.mock.calls).toEqual([
      ['Failed to load route file', failure, { file: 'beds.routes.ts' }]
    ]);
  });

  it('should write nothing to the console', () => {
    const consoleError = jest.spyOn(console, 'error');

    expect(() =>
      reportRouteLoadFailure(fakeLogger(), 'beds.routes.ts', new TypeError('x'))
    ).toThrow();

    expect(consoleError).not.toHaveBeenCalled();
  });
});
