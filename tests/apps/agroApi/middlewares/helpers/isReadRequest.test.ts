import { isReadRequest } from '../../../../../src/apps/agroApi/middlewares/helpers/index.js';
import { buildFakeRequest } from '../fixtures/requestLoggerFakes.js';

describe('read request', () => {
  it.each(['GET', 'HEAD'])('should take %s as a read', (method) => {
    expect(isReadRequest(buildFakeRequest({ method }))).toBe(true);
  });

  it.each(['POST', 'DELETE', 'OPTIONS'])(
    'should not take %s as a read',
    (method) => {
      expect(isReadRequest(buildFakeRequest({ method }))).toBe(false);
    }
  );
});
