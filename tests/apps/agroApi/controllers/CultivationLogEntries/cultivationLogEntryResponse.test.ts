import {
  toCultivationLogEntryResponse,
  toListedCultivationLogEntryResponse
} from '../../../../../src/apps/agroApi/controllers/CultivationLogEntries/cultivationLogEntryResponse.js';
import {
  cultivationLogEntryResponseSchema,
  listedCultivationLogEntryResponseSchema
} from '../../../../../src/apps/agroApi/controllers/CultivationLogEntries/responseSchemas.js';
import { CultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { randomPlantInstanceId } from '../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { CultivationLogEntryMother } from '../../../../Contexts/Agro/CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { throughJson } from '../../../../shared/utils/throughJson.js';

const asJson = (entry: CultivationLogEntry): unknown =>
  throughJson(toCultivationLogEntryResponse(entry.toPrimitives()));

const movedTogether = (): CultivationLogEntry =>
  CultivationLogEntryMother.betweenLocations({
    plantInstanceIds: [randomPlantInstanceId(), randomPlantInstanceId()]
  });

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
      expect(Object.keys(body as object).includes('plantInstanceIds')).toBe(
        kind.scope === 'crops'
      );
      expect(cultivationLogEntryResponseSchema.safeParse(body).success).toBe(
        true
      );
    }
  );

  it.each([
    ['without a name', {}],
    ['with a supplier', { nursery: 'Vivero', supplier: 'Vivero' }]
  ])('has no answer for a planting with details %s', (_case, details) => {
    const body = {
      ...(asJson(CultivationLogEntryMother.seedlingPlanting()) as object),
      details
    };

    expect(cultivationLogEntryResponseSchema.safeParse(body).success).toBe(
      false
    );
  });

  it.each([
    ['handover', 'crops'],
    ['transplant', 'bed']
  ] as const)('has no answer for a %s with scope %s', (type, scope) => {
    const body = {
      ...(asJson(
        CultivationLogEntryMother.of({ type, scope: 'instance' })
      ) as object),
      scope
    };

    expect(cultivationLogEntryResponseSchema.safeParse(body).success).toBe(
      false
    );
  });

  describe.each(CultivationLogEntryMother.AUTOMATIC_KINDS)(
    'for automatic kind $type',
    (kind) => {
      it.each([
        ['bed scope', { scope: 'bed' }],
        ['instance scope', { scope: 'instance' }],
        ['notes', { notes: 'Under the leaves' }]
      ])('rejects response having %s', (_changeName, change) => {
        const body = asJson(CultivationLogEntryMother.of(kind)) as object;

        const result = cultivationLogEntryResponseSchema.safeParse({
          ...body,
          ...change
        });

        expect(result.success).toBe(false);
      });
    }
  );

  it.each([
    [0, false],
    [1, true],
    [1000, true],
    [1001, false]
  ])('has an answer for a set of %i crops: %s', (count, expected) => {
    const body = {
      ...(asJson(CultivationLogEntryMother.forCrops()) as object),
      plantInstanceIds: Array.from({ length: count }, () =>
        randomPlantInstanceId()
      )
    };

    expect(cultivationLogEntryResponseSchema.safeParse(body).success).toBe(
      expected
    );
  });

  it('names the author and hides the version and the location that a crop left', () => {
    const body = asJson(
      CultivationLogEntryMother.betweenLocations({
        recordedBy: 'garden-editor',
        version: 1
      })
    );

    expect(body).toHaveProperty('recordedBy', 'garden-editor');
    for (const field of ['originLocationId', 'originLocationName', 'version']) {
      expect(body).not.toHaveProperty(field);
    }
    expect(cultivationLogEntryResponseSchema.safeParse(body).success).toBe(
      true
    );
  });

  it.each([
    ['transplant', 'arrival', CultivationLogEntryMother.betweenLocations()],
    ['transplant', 'departure', CultivationLogEntryMother.betweenLocations()],
    ['transplant of a set', 'arrival', movedTogether()],
    ['transplant of a set', 'departure', movedTogether()],
    ['pricking out', 'arrival', CultivationLogEntryMother.prickingOut()],
    ['pricking out', 'departure', CultivationLogEntryMother.prickingOut()]
  ] as const)(
    'answers a %s of which only the %s can be seen without the other side',
    (_type, kind, entry) => {
      const locationId =
        kind === 'arrival' ? entry.locationId : entry.originLocationId;
      const view = entry.seenFrom({
        shared: [{ ownerId: entry.userId, locationIds: [locationId ?? ''] }]
      });
      const body = throughJson(
        toCultivationLogEntryResponse(view?.fields ?? entry.toPrimitives())
      );

      expect(view?.kind).toBe(kind);
      expect(cultivationLogEntryResponseSchema.parse(body)).toStrictEqual(body);
      for (const field of [
        'userId',
        'originBedName',
        'originLocationId',
        'originLocationName',
        'version'
      ]) {
        expect(body).not.toHaveProperty(field);
      }
    }
  );

  it.each([
    'userId',
    'version',
    'metadata',
    'originLocationId',
    'originLocationName'
  ])('does not let %s out in a response', (field) => {
    const body = {
      ...toCultivationLogEntryResponse(
        CultivationLogEntryMother.forBed().toPrimitives()
      ),
      [field]: 'x'
    };

    expect(cultivationLogEntryResponseSchema.safeParse(body).success).toBe(
      false
    );
  });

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

describe('toListedCultivationLogEntryResponse', () => {
  it.each(CultivationLogEntryMother.KINDS)(
    'answers a $type with scope $scope marked as own or shared',
    (kind) => {
      const entry = CultivationLogEntryMother.of(kind);

      const body = throughJson(
        toListedCultivationLogEntryResponse({
          kind: 'complete',
          fields: entry.toPrimitives(),
          permission: 'editor'
        })
      );

      expect(body).toStrictEqual({
        ...(asJson(entry) as object),
        permission: 'editor'
      });
      expect(listedCultivationLogEntryResponseSchema.parse(body)).toStrictEqual(
        body
      );
      expect(cultivationLogEntryResponseSchema.safeParse(body).success).toBe(
        false
      );
    }
  );
});
