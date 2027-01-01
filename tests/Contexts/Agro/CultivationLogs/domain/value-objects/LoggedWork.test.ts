import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import {
  CULTIVATION_LOG_TYPES,
  type CultivationLogType,
  MULCH_MATERIALS,
  SOIL_PREPARATION_METHODS
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { LoggedWork } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/value-objects/LoggedWork.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';
import { CultivationLogEntryMother } from '../mothers/CultivationLogEntryMother.js';

const TYPES_WITHOUT_DETAILS: ReadonlySet<CultivationLogType> = new Set([
  'weeding',
  'staking',
  'thinning',
  'sowing'
]);

describe('LoggedWork', () => {
  it.each(
    CULTIVATION_LOG_TYPES.filter((type) => !TYPES_WITHOUT_DETAILS.has(type))
  )('keeps the full details of %s', (type) => {
    const details = CultivationLogEntryMother.detailsOf(type);

    expect(LoggedWork.create(type, details).details).toStrictEqual(details);
  });

  it.each([
    'fertilization',
    'treatment',
    'transplant',
    'recovery',
    'handover',
    'prickingOut'
  ] as const)('keeps the minimum details of %s and adds no other', (type) => {
    const details = CultivationLogEntryMother.detailsOf(type, 'minimum');

    expect(LoggedWork.create(type, details).details).toStrictEqual(details);
  });

  it.each([
    'watering',
    'pruning',
    'harvest',
    'weeding',
    'mulching',
    'staking',
    'soilPreparation',
    'thinning',
    'sowing',
    'seedlingPlanting'
  ] as const)('holds no details for a %s that gives none', (type) => {
    expect(LoggedWork.create(type).details).toBeUndefined();
    expect(LoggedWork.create(type, {}).details).toBeUndefined();
  });

  it.each([
    ['fertilization', 'product'],
    ['fertilization', 'method'],
    ['treatment', 'target'],
    ['treatment', 'product'],
    ['transplant', 'fromBedId'],
    ['transplant', 'toBedId'],
    ['prickingOut', 'fromBedId'],
    ['prickingOut', 'toBedId'],
    ['recovery', 'anomalySlug'],
    ['handover', 'direction']
  ] as const)('refuses a %s without its %s', (type, missing) => {
    const details = {
      ...CultivationLogEntryMother.detailsOf(type),
      [missing]: undefined
    };

    expect(domainErrorFields(() => LoggedWork.create(type, details))).toEqual([
      `details.${missing}`
    ]);
  });

  it.each([
    ['fertilization', 'method', 'drip'],
    ['pruning', 'kind', 'severe'],
    ['pruning', 'intensity', 'extreme'],
    ['treatment', 'target', 'weeds'],
    ['treatment', 'anomalySlug', ' '],
    ['transplant', 'toBedId', 'north'],
    ['prickingOut', 'toBedId', 'north'],
    ['mulching', 'material', 'gravel'],
    ['soilPreparation', 'method', 'sweeping'],
    ['recovery', 'anomalySlug', ' '],
    ['handover', 'direction', 'sideways'],
    ['seedlingPlanting', 'nursery', 'v'.repeat(101)],
    ['seedlingPlanting', 'nursery', ' '],
    ['seedlingPlanting', 'nursery', 7],
    ['seedlingPlanting', 'supplier', 'Vivero del barrio']
  ] as const)(
    'refuses a %s whose %s is not a valid value',
    (type, key, value) => {
      const details = {
        ...CultivationLogEntryMother.detailsOf(type),
        [key]: value
      };

      expect(domainErrorFields(() => LoggedWork.create(type, details))).toEqual(
        [`details.${key}`]
      );
    }
  );

  it.each(CultivationLogEntryMother.DETAIL_CHOICES)(
    'accepts a $type whose $key is $value',
    ({ type, key, value }) => {
      const details = {
        ...CultivationLogEntryMother.detailsOf(type),
        [key]: value
      };

      expect(LoggedWork.create(type, details).details).toStrictEqual(details);
    }
  );

  it('names what a mulch is made of and how the soil is prepared', () => {
    expect(MULCH_MATERIALS).toEqual([
      'straw',
      'leaves',
      'grassClippings',
      'woodChips',
      'compost',
      'cardboard',
      'film',
      'other'
    ]);
    expect(SOIL_PREPARATION_METHODS).toEqual([
      'digging',
      'ploughing',
      'tilling',
      'loosening',
      'raking',
      'other'
    ]);
  });

  it.each(['transplant', 'prickingOut'] as const)(
    'tells the change of bed of a %s',
    (type) => {
      const fromBedId = randomBedId();
      const toBedId = randomBedId();

      expect(
        LoggedWork.create(type, { fromBedId, toBedId }).bedChange
      ).toStrictEqual({ fromBedId, toBedId });
    }
  );

  it('hands out details that cannot be changed', () => {
    const { details } = LoggedWork.create(
      'fertilization',
      CultivationLogEntryMother.detailsOf('fertilization')
    );

    expect(Object.isFrozen(details)).toBe(true);
    expect(details).toHaveProperty('amount.value', 250);
    expect(() => Object.assign(details ?? {}, { method: 'soil' })).toThrow(
      TypeError
    );
  });

  it.each(['departure', 'arrival'])(
    'holds the %s of a handover, which is no change of bed',
    (direction) => {
      const work = LoggedWork.create('handover', { direction });

      expect(work.details).toStrictEqual({ direction });
      expect(work.bedChange).toBeUndefined();
    }
  );

  it.each(['fromBedId', 'toBedId'])(
    'refuses a handover that names the other bed in %s',
    (key) => {
      const details = { direction: 'arrival', [key]: randomBedId() };

      expect(
        domainErrorFields(() => LoggedWork.create('handover', details))
      ).toEqual([`details.${key}`]);
    }
  );

  it('stores the slug of an anomaly trimmed', () => {
    expect(
      LoggedWork.create('recovery', { anomalySlug: ' aphids ' }).details
    ).toEqual({ anomalySlug: 'aphids' });
  });

  it.each([{ kind: 'formation' }, { intensity: 'high' }])(
    'accepts a pruning that only says %p',
    (details) => {
      expect(LoggedWork.create('pruning', details).details).toStrictEqual(
        details
      );
    }
  );

  it.each(['transplant', 'prickingOut'] as const)(
    'refuses a %s to the bed the crop was already in',
    (type) => {
      const bedId = randomBedId();

      expect(
        domainErrorFields(() =>
          LoggedWork.create(type, { fromBedId: bedId, toBedId: bedId })
        )
      ).toEqual(['details.toBedId']);
    }
  );

  it('refuses an unknown type', () => {
    expect(domainErrorFields(() => LoggedWork.create('grafting'))).toEqual([
      'type'
    ]);
  });

  it.each(CULTIVATION_LOG_TYPES)(
    'refuses a detail that %s does not define',
    (type) => {
      const details = {
        ...CultivationLogEntryMother.detailsOf(type),
        isLast: true
      };

      expect(domainErrorFields(() => LoggedWork.create(type, details))).toEqual(
        ['details.isLast']
      );
    }
  );
});
