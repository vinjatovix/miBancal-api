import { plantInstanceRemovedFromBedPayloadSchema } from '../../../../../../src/Contexts/Agro/PlantInstances/application/events/index.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceRemoved } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { random } from '../../../../shared/fixtures/random.js';

describe('plantInstanceRemovedFromBedPayloadSchema', () => {
  const validPayload = (): Record<string, unknown> => ({
    ...new PlantInstanceRemoved({
      plantInstanceId: random.uuid(),
      ownerId: random.uuid(),
      bedId: random.uuid(),
      reason: CropEndReason.HARVESTED,
      removedAt: '2026-12-08T10:15:30.000Z',
      removedBy: 'gardener'
    }).payload
  });

  const rejectedPathsOf = (payload: Record<string, unknown>): unknown[] => {
    const result = plantInstanceRemovedFromBedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);

    return result.error?.issues.map((issue) => issue.path) ?? [];
  };

  it('extracts the crop owner, the bed the crop left, and the removal reason', () => {
    const payload = validPayload();

    const result = plantInstanceRemovedFromBedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      ownerId: payload.ownerId,
      bedId: payload.bedId,
      reason: payload.reason
    });
  });

  it('accepts a payload without a reason', () => {
    const payload = validPayload();
    delete payload.reason;

    const result = plantInstanceRemovedFromBedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      ownerId: payload.ownerId,
      bedId: payload.bedId
    });
  });

  it.each([
    ['without the user who removed the crop', { removedBy: undefined }],
    ['without a reason', { reason: undefined }],
    ['with fields it does not know', { removalNote: 'pulled by hand' }]
  ])('keeps reading a payload %s', (_case, change) => {
    const result = plantInstanceRemovedFromBedPayloadSchema.safeParse({
      ...validPayload(),
      ...change
    });

    expect(result.success).toBe(true);
  });

  it.each([
    ['without an owner', { ownerId: undefined }, 'ownerId'],
    ['with an owner that is not a UUID', { ownerId: 'nobody' }, 'ownerId'],
    ['produced before it named the bed', { bedId: undefined }, 'bedId'],
    ['with a bed that is not a UUID', { bedId: 'north' }, 'bedId']
  ])('rejects a payload %s', (_case, change, path) => {
    expect(rejectedPathsOf({ ...validPayload(), ...change })).toEqual([[path]]);
  });
});
