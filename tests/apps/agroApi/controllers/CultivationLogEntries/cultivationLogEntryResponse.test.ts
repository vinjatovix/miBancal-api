import { toCultivationLogEntryResponse } from '../../../../../src/apps/agroApi/controllers/CultivationLogEntries/cultivationLogEntryResponse.js';
import { cultivationLogEntryResponseSchema } from '../../../../../src/apps/agroApi/controllers/CultivationLogEntries/responseSchemas.js';
import { CultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { CultivationLogEntryMother } from '../../../../Contexts/Agro/CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { throughJson } from '../../../../shared/utils/throughJson.js';

const asJson = (entry: CultivationLogEntry): unknown =>
  throughJson(toCultivationLogEntryResponse(entry));

const holdsNull = (value: unknown): boolean => {
  if (value === null) return true;
  if (typeof value !== 'object') return false;

  return Object.values(value).some(holdsNull);
};

describe('toCultivationLogEntryResponse', () => {
  it.each(CultivationLogEntryMother.KINDS)(
    'answers every field of a $type with scope $scope except its owner',
    (kind) => {
      const entry = CultivationLogEntryMother.of(kind);
      const { userId: _owner, ...fields } = entry.toPrimitives();

      const body = asJson(entry);

      expect(body).toStrictEqual({
        ...fields,
        recordedAt: CultivationLogEntryMother.RECORDED_AT.toISOString()
      });
      expect(cultivationLogEntryResponseSchema.parse(body)).toStrictEqual(body);
    }
  );

  it.each(CultivationLogEntryMother.KINDS)(
    'leaves out what a $type with scope $scope does not hold',
    (kind) => {
      const entry = CultivationLogEntryMother.of(kind, {}, 'minimum');

      const body = asJson(entry);

      expect(holdsNull(body)).toBe(false);
      expect(body).not.toHaveProperty('notes');
      expect(Object.keys(body as object).includes('details')).toBe(
        entry.details !== undefined
      );
      expect(Object.keys(body as object).includes('plantInstanceId')).toBe(
        kind.scope === 'instance'
      );
      expect(cultivationLogEntryResponseSchema.safeParse(body).success).toBe(
        true
      );
    }
  );

  it.each(['userId', 'version', 'metadata'])(
    'does not let %s out in a response',
    (field) => {
      const body = {
        ...toCultivationLogEntryResponse(CultivationLogEntryMother.forBed()),
        [field]: 'x'
      };

      expect(cultivationLogEntryResponseSchema.safeParse(body).success).toBe(
        false
      );
    }
  );

  it('includes historical bedName, locationId and cropsSnapshot when present', () => {
    const entry = CultivationLogEntry.fromPrimitives({
      ...CultivationLogEntryMother.forCrop().toPrimitives(),
      bedName: 'Bancal Tomates',
      locationId: '01a29959-adaa-7176-8cf0-fad8ab288654',
      cropsSnapshot: [
        {
          plantInstanceId: '01a29959-adaa-7176-8cf0-fc55780a2cc9',
          plantId: '01a29959-adaa-7176-8cf0-fc55780a2cca'
        }
      ]
    });

    const body = asJson(entry) as Record<string, unknown>;

    expect(body.bedName).toBe('Bancal Tomates');
    expect(body.locationId).toBe('01a29959-adaa-7176-8cf0-fad8ab288654');
    expect(body.cropsSnapshot).toEqual([
      {
        plantInstanceId: '01a29959-adaa-7176-8cf0-fc55780a2cc9',
        plantId: '01a29959-adaa-7176-8cf0-fc55780a2cca'
      }
    ]);
    expect(cultivationLogEntryResponseSchema.parse(body)).toStrictEqual(body);
  });
});
