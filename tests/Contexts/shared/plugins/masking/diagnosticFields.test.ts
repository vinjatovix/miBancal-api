import { rootFormat } from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { maskAttributes } from '../../../../../src/Contexts/shared/plugins/masking/maskValue.js';

const DIAGNOSTIC_FIELDS = {
  'request.id': '0193c0de-7b7a-7000-8000-000000000001',
  userId: '0193c0de-7b7a-7000-8000-000000000002',
  'http.route': '/api/v1/plants/:idOrSlug',
  'http.response.status_code': 200,
  'http.server.request.duration_ms': 12.34,
  recipientDomain: 'example.com',
  cells: 42,
  resumeToken: '8265F1C2000000012B022C0100296E5A1004',
  emailValidated: true,
  locations: 2,
  seedLots: 3,
  plantLikes: 4
};

describe('diagnostic fields', () => {
  it('should stay as they are in a log entry', () => {
    const entry = { level: 'info', message: 'Done', ...DIAGNOSTIC_FIELDS };

    const masked = rootFormat().transform(entry);

    expect(masked).toMatchObject(DIAGNOSTIC_FIELDS);
  });

  it('should stay as they are on a span', () => {
    expect(maskAttributes(DIAGNOSTIC_FIELDS)).toEqual(DIAGNOSTIC_FIELDS);
  });
});
