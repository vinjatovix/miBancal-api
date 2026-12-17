import { locationDeletedPayloadSchema } from '../../../../../../src/Contexts/Agro/Locations/application/events/index.js';
import { random } from '../../../../shared/fixtures/random.js';

describe('locationDeletedPayloadSchema', () => {
  const validPayload = (): Record<string, unknown> => ({
    locationId: random.uuid(),
    ownerId: random.uuid(),
    deletedBy: 'grower',
    occurredAt: '2026-12-17T10:00:00.000Z'
  });

  it('extracts the location owner and the user who deleted the location', () => {
    const payload = validPayload();

    const result = locationDeletedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      ownerId: payload.ownerId,
      deletedBy: 'grower'
    });
  });

  it('rejects a payload without an owner', () => {
    const { ownerId: _ownerId, ...payload } = validPayload();

    const result = locationDeletedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['ownerId']
    ]);
  });

  it('rejects an owner that is not a UUID', () => {
    const result = locationDeletedPayloadSchema.safeParse({
      ...validPayload(),
      ownerId: 'not-a-uuid'
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['ownerId']
    ]);
  });

  it('rejects a payload without the user who deleted the location', () => {
    const { deletedBy: _deletedBy, ...payload } = validPayload();

    const result = locationDeletedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['deletedBy']
    ]);
  });

  it('rejects an empty deleter', () => {
    const result = locationDeletedPayloadSchema.safeParse({
      ...validPayload(),
      deletedBy: ''
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['deletedBy']
    ]);
  });
});
