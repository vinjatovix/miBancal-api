import { plantInstanceTransplantedPayloadSchema } from '../../../../../../src/Contexts/Agro/PlantInstances/application/events/index.js';
import { PlantInstanceTransplanted } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { random } from '../../../../shared/fixtures/random.js';

describe('plantInstanceTransplantedPayloadSchema', () => {
  const validPayload = (): Record<string, unknown> => ({
    ...new PlantInstanceTransplanted({
      plantInstanceId: random.uuid(),
      ownerId: random.uuid(),
      fromBedId: random.uuid(),
      toBedId: random.uuid(),
      toSeedbed: false,
      transplantedAt: '2026-04-15',
      transplantedBy: 'gardener'
    }).payload
  });

  const rejectedPathsOf = (payload: Record<string, unknown>): unknown[] => {
    const result = plantInstanceTransplantedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);

    return result.error?.issues.map((issue) => issue.path) ?? [];
  };

  it('extracts the crop owner and the bed the crop left', () => {
    const payload = validPayload();

    const result = plantInstanceTransplantedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      ownerId: payload.ownerId,
      fromBedId: payload.fromBedId
    });
  });

  it.each([
    ['without the bed the crop went to', { toBedId: undefined }],
    ['without the move day', { transplantedAt: undefined }],
    ['without the user who moved the crop', { transplantedBy: undefined }],
    ['without toSeedbed', { toSeedbed: undefined }],
    ['with toSeedbed: true', { toSeedbed: true }],
    ['with toSeedbed: false', { toSeedbed: false }],
    ['with fields it does not know', { reason: 'more sun' }]
  ])(
    'keeps reading a payload %s, a field it does not read',
    (_case, change) => {
      const result = plantInstanceTransplantedPayloadSchema.safeParse({
        ...validPayload(),
        ...change
      });

      expect(result.success).toBe(true);
    }
  );

  it.each([
    ['without an owner', { ownerId: undefined }, 'ownerId'],
    ['with an owner that is not a UUID', { ownerId: 'nobody' }, 'ownerId'],
    ['without the bed the crop left', { fromBedId: undefined }, 'fromBedId'],
    ['with a left bed that is not a UUID', { fromBedId: 'north' }, 'fromBedId']
  ])('rejects a payload %s', (_case, change, path) => {
    expect(rejectedPathsOf({ ...validPayload(), ...change })).toEqual([[path]]);
  });
});
