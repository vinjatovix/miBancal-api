import { bedDeletedPayloadSchema } from '../../../../../../src/Contexts/Agro/Beds/application/events/index.js';
import { random } from '../../../../shared/fixtures/random.js';

describe('bedDeletedPayloadSchema', () => {
  const validPayload = (): Record<string, unknown> => ({
    bedId: random.uuid(),
    ownerId: random.uuid(),
    deletedBy: 'gardener',
    occurredAt: '2026-11-17T10:00:00.000Z'
  });

  it('extracts the bed owner and the user who deleted the bed', () => {
    const payload = validPayload();

    const result = bedDeletedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      ownerId: payload.ownerId,
      deletedBy: 'gardener'
    });
  });

  it('rejects a payload without an owner', () => {
    const { ownerId: _ownerId, ...payload } = validPayload();

    const result = bedDeletedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['ownerId']
    ]);
  });

  it('rejects an owner that is not a UUID', () => {
    const result = bedDeletedPayloadSchema.safeParse({
      ...validPayload(),
      ownerId: 'not-a-uuid'
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['ownerId']
    ]);
  });

  it('rejects a payload without the user who deleted the bed', () => {
    const { deletedBy: _deletedBy, ...payload } = validPayload();

    const result = bedDeletedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['deletedBy']
    ]);
  });

  it('rejects an empty deleter', () => {
    const result = bedDeletedPayloadSchema.safeParse({
      ...validPayload(),
      deletedBy: ''
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['deletedBy']
    ]);
  });
});
