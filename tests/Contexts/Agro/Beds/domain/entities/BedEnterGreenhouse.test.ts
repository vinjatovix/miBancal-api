import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { BedFactory } from '../mothers/BedFactory.js';

const AT = new Date('2026-12-15T10:00:00.000Z');

describe('Bed.enterGreenhouse', () => {
  it.each([undefined, 'outdoor', 'indoor'] as const)(
    'turns a bed with environment %s into a greenhouse bed',
    (environment) => {
      const bed = BedFactory.create(environment ? { environment } : {});

      bed.enterGreenhouse('grower', AT);

      expect(bed.environment).toBe('greenhouse');
      expect(bed.metadata.updatedAt).toEqual(AT);
      expect(bed.metadata.updatedBy).toBe('grower');
    }
  );

  it('leaves a greenhouse bed and its audit data alone', () => {
    const bed = BedFactory.create({ environment: 'greenhouse' });
    const before = bed.metadata;

    bed.enterGreenhouse('grower', AT);

    expect(bed.metadata).toBe(before);
  });

  it('refuses a deleted bed', () => {
    const bed = BedFactory.create();
    bed.markAsDeleted('grower', AT);

    expect(() => bed.enterGreenhouse('grower', AT)).toThrow(
      DomainConflictException
    );
  });
});
