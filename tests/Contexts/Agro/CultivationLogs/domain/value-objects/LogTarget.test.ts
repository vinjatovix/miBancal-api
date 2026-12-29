import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { LogTarget } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/value-objects/LogTarget.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';

describe('LogTarget', () => {
  const bedId = randomBedId();
  const plantInstanceId = randomPlantInstanceId();

  it('holds the bed of a bed entry and no crop', () => {
    const target = LogTarget.create({ scope: 'bed', bedId });

    expect(target.state).toEqual({ scope: 'bed', bedId });
    expect(target.plantInstanceId).toBeUndefined();
  });

  it('holds the crop of a crop entry', () => {
    const target = LogTarget.create({ scope: 'instance', plantInstanceId });

    expect(target.state).toEqual({ scope: 'instance', plantInstanceId });
    expect(target.plantInstanceId).toBe(plantInstanceId);
  });

  it('holds the bed and the crops of a set, in the order sent', () => {
    const plantInstanceIds = [plantInstanceId, randomPlantInstanceId()];

    for (const ids of [plantInstanceIds, plantInstanceIds.toReversed()]) {
      const target = LogTarget.create({
        scope: 'crops',
        bedId,
        plantInstanceIds: ids
      });

      expect(target.state).toEqual({
        scope: 'crops',
        bedId,
        plantInstanceIds: ids
      });
      expect(target.plantInstanceIds).toEqual(ids);
      expect(target.plantInstanceId).toBeUndefined();
    }
  });

  it('names its crops in one list, whatever the scope, and none for a bed', () => {
    const plantInstanceIds = [plantInstanceId, randomPlantInstanceId()];

    expect(
      [
        { scope: 'bed', bedId },
        { scope: 'instance', plantInstanceId },
        { scope: 'crops', bedId, plantInstanceIds }
      ].map((input) => LogTarget.create(input).namedCropIds)
    ).toEqual([undefined, [plantInstanceId], plantInstanceIds]);
  });

  it.each([
    ['an unknown scope', { scope: 'garden', bedId }, 'scope'],
    [
      'a bed target that names a crop',
      { scope: 'bed', bedId, plantInstanceId },
      'plantInstanceId'
    ],
    ['a bed target without a bed', { scope: 'bed' }, 'bedId'],
    [
      'a bed target whose bed is not a UUID',
      { scope: 'bed', bedId: 'north' },
      'bedId'
    ],
    ['a crop target without a crop', { scope: 'instance' }, 'plantInstanceId'],
    [
      'a crop target that also gives a bed',
      { scope: 'instance', plantInstanceId, bedId },
      'bedId'
    ],
    [
      'a crop target whose crop is not a UUID',
      { scope: 'instance', plantInstanceId: 'tomato' },
      'plantInstanceId'
    ],
    [
      'a bed target that names a set',
      { scope: 'bed', bedId, plantInstanceIds: [plantInstanceId] },
      'plantInstanceIds'
    ],
    [
      'a crop target that names a set',
      {
        scope: 'instance',
        plantInstanceId,
        plantInstanceIds: [plantInstanceId]
      },
      'plantInstanceIds'
    ]
  ])('refuses %s', (_label, input, field) => {
    expect(domainErrorFields(() => LogTarget.create(input))).toEqual([field]);
  });

  describe('that is a set', () => {
    const repeated = randomPlantInstanceId();
    const setOf = (count: number): string[] =>
      Array.from({ length: count }, () => randomPlantInstanceId());

    const REFUSALS = [
      [
        'that names one crop, before its bed is missed',
        { plantInstanceId, plantInstanceIds: undefined },
        ['plantInstanceId']
      ],
      [
        'without a bed, before its size is looked at',
        { plantInstanceIds: [] },
        ['bedId']
      ],
      [
        'whose bed is not a UUID',
        { bedId: 'north', plantInstanceIds: setOf(1) },
        ['bedId']
      ],
      [
        'without crops',
        { bedId, plantInstanceIds: undefined },
        ['plantInstanceIds']
      ],
      ['that is empty', { bedId, plantInstanceIds: [] }, ['plantInstanceIds']],
      [
        'of 1001 crops, before its repeats',
        { bedId, plantInstanceIds: [...setOf(999), repeated, repeated] },
        ['plantInstanceIds']
      ],
      [
        'with repeats, on each one after the first',
        {
          bedId,
          plantInstanceIds: [repeated, ...setOf(1), repeated, repeated]
        },
        ['plantInstanceIds.2', 'plantInstanceIds.3']
      ],
      [
        'with an id that is not a UUID',
        { bedId, plantInstanceIds: [...setOf(1), 'tomato'] },
        ['plantInstanceIds.1']
      ]
    ] as const;

    it.each(REFUSALS)('is refused %s', (_label, input, fields) => {
      expect(
        domainErrorFields(() => LogTarget.create({ scope: 'crops', ...input }))
      ).toEqual(fields);
    });

    it.each(REFUSALS)(
      'is refused when it is stored %s',
      (_label, input, fields) => {
        expect(
          domainErrorFields(() =>
            LogTarget.fromStored({ scope: 'crops', ...input })
          )
        ).toEqual(fields);
      }
    );

    it('is restored as it was', () => {
      const plantInstanceIds = setOf(3);

      expect(
        LogTarget.fromStored({ scope: 'crops', bedId, plantInstanceIds }).state
      ).toEqual({ scope: 'crops', bedId, plantInstanceIds });
    });

    it('hands out crops that cannot be changed', () => {
      const { plantInstanceIds } = LogTarget.create({
        scope: 'crops',
        bedId,
        plantInstanceIds: setOf(2)
      });

      expect(plantInstanceIds).toHaveLength(2);
      expect(Object.isFrozen(plantInstanceIds)).toBe(true);
    });

    it.each(['bed', 'instance'])(
      'is refused in a stored target with scope %s',
      (scope) => {
        expect(
          domainErrorFields(() =>
            LogTarget.fromStored({
              scope,
              bedId,
              ...(scope === 'instance' && { plantInstanceId }),
              plantInstanceIds: setOf(1)
            })
          )
        ).toEqual(['plantInstanceIds']);
      }
    );
  });

  it('restores a stored crop target together with its derived bed', () => {
    const target = LogTarget.fromStored({
      scope: 'instance',
      plantInstanceId,
      bedId
    });

    expect(target.state).toEqual({ scope: 'instance', plantInstanceId });
  });

  it('refuses a stored bed target that names a crop', () => {
    expect(
      domainErrorFields(() =>
        LogTarget.fromStored({ scope: 'bed', bedId, plantInstanceId })
      )
    ).toEqual(['plantInstanceId']);
  });
});
