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
    ]
  ])('refuses %s', (_label, input, field) => {
    expect(domainErrorFields(() => LogTarget.create(input))).toEqual([field]);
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
