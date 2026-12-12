import { plantInstanceRemovedPayloadSchema } from '../../../../../../src/Contexts/Agro/PlantInstances/application/events/index.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceRemoved } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { random } from '../../../../shared/fixtures/random.js';

describe('plantInstanceRemovedPayloadSchema', () => {
  const validPayload = (): Record<string, unknown> => ({
    ...new PlantInstanceRemoved({
      plantInstanceId: random.uuid(),
      ownerId: random.uuid(),
      bedId: random.uuid(),
      reason: CropEndReason.DEAD,
      removedAt: '2026-12-08T10:15:30.000Z',
      removedBy: 'gardener'
    }).payload
  });

  const rejectedPathsOf = (payload: Record<string, unknown>): unknown[] => {
    const result = plantInstanceRemovedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);

    return result.error?.issues.map((issue) => issue.path) ?? [];
  };

  it('extracts only the crop owner', () => {
    const payload = validPayload();

    const result = plantInstanceRemovedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ ownerId: payload.ownerId });
  });

  it.each([
    ['without the user who removed the crop', { removedBy: undefined }],
    ['with an empty remover', { removedBy: '' }],
    ['without a reason', { reason: undefined }],
    ['produced before it named the bed', { bedId: undefined }]
  ])('keeps reading a payload %s, a field it does not read', (_case, gap) => {
    const result = plantInstanceRemovedPayloadSchema.safeParse({
      ...validPayload(),
      ...gap
    });

    expect(result.success).toBe(true);
  });

  it('keeps reading a payload that gained fields it does not know', () => {
    const result = plantInstanceRemovedPayloadSchema.safeParse({
      ...validPayload(),
      removalNote: 'pulled by hand'
    });

    expect(result.success).toBe(true);
  });

  it('rejects a payload without an owner', () => {
    const { ownerId: _ownerId, ...payload } = validPayload();

    expect(rejectedPathsOf(payload)).toEqual([['ownerId']]);
  });

  it('rejects an owner that is not a UUID', () => {
    expect(
      rejectedPathsOf({ ...validPayload(), ownerId: 'not-a-uuid' })
    ).toEqual([['ownerId']]);
  });
});
