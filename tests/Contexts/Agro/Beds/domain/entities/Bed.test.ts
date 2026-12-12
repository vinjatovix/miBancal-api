import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { BedName } from '../../../../../../src/Contexts/Agro/Beds/domain/BedName.js';
import { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedClassificationChanges } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedClassificationChanges.js';
import type { BedProps } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedProps.js';
import { BedDeleted } from '../../../../../../src/Contexts/Agro/Beds/domain/events/index.js';
import {
  BED_ENVIRONMENTS,
  type BedEnvironment
} from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import { RECTANGLE_SHAPE } from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedShape.js';
import {
  BED_TYPES,
  type BedType
} from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { bedDomainMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { BedFactory } from '../mothers/BedFactory.js';

describe('Bed (unit)', () => {
  let bed: Bed;

  const BED_DIMENSION = 200;
  const BED_DEPTH = 40;
  const BED_NAME = 'Test Bed';

  beforeEach(() => {
    bed = new Bed({
      id: randomBedId(),
      userId: randomUserId(),
      name: new BedName(BED_NAME),
      width: PositiveNumber.create(BED_DIMENSION),
      height: PositiveNumber.create(BED_DIMENSION),
      depth: PositiveNumber.create(BED_DEPTH),
      shape: RECTANGLE_SHAPE,
      metadata: Metadata.create('system'),
      deleted: false
    });
  });

  it('exposes correct dimensions and id', () => {
    expect(bed.id).toBeDefined();
    expect(bed.width.value).toBe(BED_DIMENSION);
    expect(bed.height.value).toBe(BED_DIMENSION);
    expect(bed.depth.value).toBe(BED_DEPTH);
  });

  it('starts at version 0 when no version is provided', () => {
    expect(bed.version).toBe(0);
  });

  it('marks bed as deleted', () => {
    bed.markAsDeleted('test-user');

    expect(bed.isDeleted).toBe(true);
    expect(bed.deletedAt).toBeInstanceOf(Date);
  });

  it('throws DomainConflictException when marking an already deleted bed as deleted', () => {
    bed.markAsDeleted('test-user');

    expect(() => bed.markAsDeleted('test-user')).toThrow(
      DomainConflictException
    );
  });

  describe('rename', () => {
    it('changes only name', () => {
      const original = bedDomainMapper.toPrimitives(bed);

      bed.rename('New Name', 'test-user');
      const result = bedDomainMapper.toPrimitives(bed);

      expect(result.name).toBe('New Name');
      expect(result.width).toBe(original.width);
      expect(result.height).toBe(original.height);
      expect(result.depth).toBe(original.depth);
      expect(result.id).toBe(original.id);
      expect(result.userId).toBe(original.userId);
      expect(result.version).toBe(original.version);
    });

    it('throws DomainConflictException on a soft-deleted bed', () => {
      bed.markAsDeleted('test-user');

      expect(() => bed.rename('New Name', 'test-user')).toThrow(
        DomainConflictException
      );
    });

    it('stores a padded name trimmed', () => {
      bed.rename('  New Name  ', 'test-user');

      expect(bed.name.value).toBe('New Name');
    });

    it.each([[''], ['   ']])(
      'throws InvalidArgumentException for the blank name %j',
      (name) => {
        expect(() => bed.rename(name, 'test-user')).toThrow(
          InvalidArgumentException
        );
      }
    );

    it.each([[''], ['   ']])(
      'leaves the bed unchanged when renaming to blank name %j fails',
      (name) => {
        const original = bedDomainMapper.toPrimitives(bed);

        expect(() => bed.rename(name, 'test-user')).toThrow();
        expect(bedDomainMapper.toPrimitives(bed)).toEqual(original);
      }
    );
  });

  describe('reshape', () => {
    it('changes only width when given', () => {
      const original = bedDomainMapper.toPrimitives(bed);

      bed.reshape({ width: 150 }, 'test-user');
      const result = bedDomainMapper.toPrimitives(bed);

      expect(result.width).toBe(150);
      expect(result.height).toBe(original.height);
      expect(result.depth).toBe(original.depth);
    });

    it('changes several dimensions at once', () => {
      bed.reshape({ width: 300, height: 400, depth: 50 }, 'test-user');
      const result = bedDomainMapper.toPrimitives(bed);

      expect(result.width).toBe(300);
      expect(result.height).toBe(400);
      expect(result.depth).toBe(50);
    });

    it('throws InvalidArgumentException naming field for zero width', () => {
      const before = bedDomainMapper.toPrimitives(bed);

      expect(() => bed.reshape({ width: 0 }, 'test-user')).toThrow(/width/);
      expect(bedDomainMapper.toPrimitives(bed)).toEqual(before);
    });

    it('throws InvalidArgumentException for non-finite value', () => {
      const before = bedDomainMapper.toPrimitives(bed);

      expect(() => bed.reshape({ width: Number.NaN }, 'test-user')).toThrow(
        InvalidArgumentException
      );
      expect(bedDomainMapper.toPrimitives(bed)).toEqual(before);
    });

    it('is atomic and leaves bed unchanged on invalid combined input', () => {
      const before = bedDomainMapper.toPrimitives(bed);

      expect(() =>
        bed.reshape({ width: 300, height: -1 }, 'test-user')
      ).toThrow();
      expect(bedDomainMapper.toPrimitives(bed)).toEqual(before);
    });

    it('throws DomainConflictException on a soft-deleted bed', () => {
      bed.markAsDeleted('test-user');

      expect(() => bed.reshape({ width: 150 }, 'test-user')).toThrow(
        DomainConflictException
      );
    });

    it('does not modify id, userId, version, or metadata', () => {
      const original = bedDomainMapper.toPrimitives(bed);

      bed.reshape({ width: 150 }, 'test-user');
      const result = bedDomainMapper.toPrimitives(bed);

      expect(result.id).toBe(original.id);
      expect(result.userId).toBe(original.userId);
      expect(result.version).toBe(original.version);
    });
  });

  describe('rename + reshape on deleted bed', () => {
    it('rename does not modify a deleted bed', () => {
      const deletedBed = BedFactory.randomDeleted();
      const before = bedDomainMapper.toPrimitives(deletedBed);

      expect(() => deletedBed.rename('Changed', 'test-user')).toThrow(
        DomainConflictException
      );
      expect(bedDomainMapper.toPrimitives(deletedBed)).toEqual(before);
    });
  });

  describe('audit metadata', () => {
    const OLD = new Date('2024-01-01T00:00:00.000Z');
    let audited: Bed;

    beforeEach(() => {
      audited = new Bed({
        id: randomBedId(),
        userId: randomUserId(),
        name: new BedName(BED_NAME),
        width: PositiveNumber.create(BED_DIMENSION),
        height: PositiveNumber.create(BED_DIMENSION),
        depth: PositiveNumber.create(BED_DEPTH),
        shape: RECTANGLE_SHAPE,
        metadata: Metadata.fromPrimitives({
          createdAt: OLD,
          createdBy: 'creator',
          updatedAt: OLD,
          updatedBy: 'creator'
        }),
        deleted: false
      });
    });

    const expectAuditedBy = (user: string): void => {
      expect(audited.metadata.updatedBy).toBe(user);
      expect(audited.metadata.updatedAt.getTime()).toBeGreaterThan(
        OLD.getTime()
      );
      expect(audited.metadata.createdBy).toBe('creator');
      expect(audited.metadata.createdAt).toEqual(OLD);
    };

    it('rename with a new value refreshes audit data', () => {
      audited.rename('Another name', 'editor');

      expectAuditedBy('editor');
    });

    it('rename with the same value leaves the aggregate untouched', () => {
      const metadata = audited.metadata;
      const before = bedDomainMapper.toPrimitives(audited);

      audited.rename(audited.name.value, 'editor');

      expect(audited.metadata).toBe(metadata);
      expect(bedDomainMapper.toPrimitives(audited)).toEqual(before);
    });

    it('reshape with a new value refreshes audit data', () => {
      audited.reshape({ depth: audited.depth.value + 1 }, 'editor');

      expectAuditedBy('editor');
    });

    it('reshape with the same values leaves the aggregate untouched', () => {
      const metadata = audited.metadata;

      audited.reshape(
        {
          width: audited.width.value,
          height: audited.height.value,
          depth: audited.depth.value
        },
        'editor'
      );

      expect(audited.metadata).toBe(metadata);
    });

    it('invalid reshape leaves metadata untouched', () => {
      const metadata = audited.metadata;

      expect(() => audited.reshape({ width: 0 }, 'editor')).toThrow(
        InvalidArgumentException
      );
      expect(audited.metadata).toBe(metadata);
    });

    it('rename on a deleted bed leaves metadata untouched', () => {
      const deleted = BedFactory.randomDeleted();
      const metadata = deleted.metadata;

      expect(() => deleted.rename('Other', 'editor')).toThrow(
        DomainConflictException
      );
      expect(deleted.metadata).toBe(metadata);
    });

    it('markAsDeleted records the deleting user at the deletion time', () => {
      audited.markAsDeleted('deleter');

      expectAuditedBy('deleter');
      expect(audited.metadata.updatedAt).toBe(audited.deletedAt);
    });
  });

  describe('domain events', () => {
    it('records exactly one BedDeleted fact on a genuine deletion', () => {
      const target = BedFactory.random();
      const at = new Date('2026-11-14T10:00:00.000Z');

      expect(target.pullDomainEvents()).toHaveLength(0);
      target.markAsDeleted('deleter', at);

      const events = target.pullDomainEvents();
      expect(events).toHaveLength(1);

      const [event] = events;
      expect(event).toBeInstanceOf(BedDeleted);
      expect(event?.eventName).toBe('bed.deleted');
      expect(event?.aggregateId).toBe(target.id);
      expect(event?.payload).toEqual({
        bedId: target.id,
        ownerId: target.userId,
        deletedBy: 'deleter',
        occurredAt: at.toISOString()
      });
    });

    it('stamps the BedDeleted fact with the deletion instant, not a later clock read', () => {
      const target = BedFactory.random();
      const at = new Date('2026-11-14T10:00:00.000Z');

      target.markAsDeleted('deleter', at);

      const [event] = target.pullDomainEvents();
      expect(event?.occurredAt).toEqual(at);
      expect(event?.occurredAt).toEqual(target.deletedAt);
    });

    it('records no fact when deletion is rejected on an already deleted bed', () => {
      const target = BedFactory.randomDeleted();

      expect(() => target.markAsDeleted('deleter')).toThrow(
        DomainConflictException
      );
      expect(target.pullDomainEvents()).toHaveLength(0);
    });

    it('drains the buffer so the fact is never surfaced twice', () => {
      const target = BedFactory.random();
      target.markAsDeleted('deleter');

      expect(target.pullDomainEvents()).toHaveLength(1);
      expect(target.pullDomainEvents()).toHaveLength(0);
    });
  });

  describe('syncVersion', () => {
    it.each([
      ['written', 1],
      ['unchanged', 0]
    ] as const)(
      'applies a %s outcome as the current version + %i without touching metadata',
      (outcome, step) => {
        const metadata = bed.metadata;

        bed.syncVersion(outcome);

        expect(bed.version).toBe(step);
        expect(bed.metadata).toBe(metadata);
      }
    );
  });

  describe('applyLocationSnapshot', () => {
    it('sets coordinates from the snapshot', () => {
      bed.applyLocationSnapshot(
        { latitude: 40.4168, longitude: -3.7038 },
        'gardener'
      );

      expect(bed.latitude).toBe(40.4168);
      expect(bed.longitude).toBe(-3.7038);
    });

    it('replaces a previous snapshot entirely', () => {
      bed.applyLocationSnapshot(
        { latitude: 40.4168, longitude: -3.7038 },
        'gardener'
      );

      bed.applyLocationSnapshot(
        { latitude: 41.3879, longitude: 2.1699 },
        'gardener'
      );

      expect(bed.latitude).toBe(41.3879);
      expect(bed.longitude).toBe(2.1699);
    });

    it('clears the snapshot with null', () => {
      bed.applyLocationSnapshot(
        { latitude: 40.4168, longitude: -3.7038 },
        'gardener'
      );

      bed.applyLocationSnapshot(null, 'gardener');

      expect(bed.latitude).toBeUndefined();
      expect(bed.longitude).toBeUndefined();
    });

    it('is a no-op when the resolved snapshot does not change', () => {
      bed.applyLocationSnapshot(
        { latitude: 40.4168, longitude: -3.7038 },
        'gardener'
      );
      const metadata = bed.metadata;

      bed.applyLocationSnapshot(
        { latitude: 40.4168, longitude: -3.7038 },
        'gardener'
      );

      expect(bed.metadata).toBe(metadata);
    });

    it('rejects changing the snapshot of a deleted bed', () => {
      bed.markAsDeleted('gardener');

      expect(() =>
        bed.applyLocationSnapshot(
          { latitude: 40.4168, longitude: -3.7038 },
          'gardener'
        )
      ).toThrow(DomainConflictException);
    });
  });

  describe('locationId and relocate', () => {
    it('defaults locationId to null when omitted', () => {
      expect(bed.locationId).toBeNull();
    });

    it('exposes assigned locationId', () => {
      const locationId = '11111111-1111-4111-8111-111111111111';
      const bedWithLocation = new Bed({
        id: randomBedId(),
        userId: randomUserId(),
        locationId,
        name: new BedName(BED_NAME),
        width: PositiveNumber.create(BED_DIMENSION),
        height: PositiveNumber.create(BED_DIMENSION),
        depth: PositiveNumber.create(BED_DEPTH),
        shape: RECTANGLE_SHAPE,
        metadata: Metadata.create('system'),
        deleted: false
      });

      expect(bedWithLocation.locationId).toBe(locationId);
    });

    it('relocates to a new location and updates coordinates snapshot', () => {
      const newLocationId = '22222222-2222-4222-8222-222222222222';
      const beforeMetadata = bed.metadata;

      bed.relocate(
        newLocationId,
        { latitude: 41.3879, longitude: 2.1699 },
        'gardener'
      );

      expect(bed.locationId).toBe(newLocationId);
      expect(bed.latitude).toBe(41.3879);
      expect(bed.longitude).toBe(2.1699);
      expect(bed.metadata).not.toBe(beforeMetadata);
    });

    it('relocates to a location without coordinates and clears existing coordinates', () => {
      bed.applyLocationSnapshot(
        { latitude: 40.4168, longitude: -3.7038 },
        'gardener'
      );
      const newLocationId = '22222222-2222-4222-8222-222222222222';

      bed.relocate(newLocationId, null, 'gardener');

      expect(bed.locationId).toBe(newLocationId);
      expect(bed.latitude).toBeUndefined();
      expect(bed.longitude).toBeUndefined();
    });

    it('is a no-op when relocating to same location with same coordinates', () => {
      const locationId = '11111111-1111-4111-8111-111111111111';
      bed.relocate(
        locationId,
        { latitude: 40.4168, longitude: -3.7038 },
        'gardener'
      );
      const metadata = bed.metadata;

      bed.relocate(
        locationId,
        { latitude: 40.4168, longitude: -3.7038 },
        'gardener'
      );

      expect(bed.metadata).toBe(metadata);
    });

    it('rejects relocating a deleted bed', () => {
      bed.markAsDeleted('gardener');

      expect(() =>
        bed.relocate(
          '22222222-2222-4222-8222-222222222222',
          { latitude: 41.3879, longitude: 2.1699 },
          'gardener'
        )
      ).toThrow(DomainConflictException);
    });
  });

  describe('environment and bed type', () => {
    const OLD = new Date('2024-01-01T00:00:00.000Z');
    const AT = new Date('2024-06-01T00:00:00.000Z');
    const AUDIT_KEPT = { updatedAt: OLD, updatedBy: 'creator' };
    const AUDIT_REFRESHED = { updatedAt: AT, updatedBy: 'editor' };

    type Classification = Pick<BedProps, 'environment' | 'bedType'>;

    const unknownValue = <T>(value: string): T => value as unknown as T;

    const classifiedBed = (classification: Classification = {}): Bed =>
      BedFactory.create({
        ...classification,
        metadata: Metadata.fromPrimitives({
          createdAt: OLD,
          createdBy: 'creator',
          updatedAt: OLD,
          updatedBy: 'creator'
        })
      });

    const heldClassification = (
      target: Bed
    ): {
      environment: BedEnvironment | undefined;
      bedType: BedType | undefined;
    } => ({
      environment: target.environment,
      bedType: target.bedType
    });

    const auditOf = (target: Bed): { updatedAt: Date; updatedBy: string } => ({
      updatedAt: target.metadata.updatedAt,
      updatedBy: target.metadata.updatedBy
    });

    describe('construction', () => {
      it.each(BED_ENVIRONMENTS)('exposes the %s environment', (environment) => {
        expect(classifiedBed({ environment }).environment).toBe(environment);
      });

      it.each(BED_TYPES)('exposes the %s type', (bedType) => {
        expect(classifiedBed({ bedType }).bedType).toBe(bedType);
      });

      it('holds neither attribute when none is given', () => {
        const unclassified = classifiedBed();

        expect(unclassified.environment).toBeUndefined();
        expect(unclassified.bedType).toBeUndefined();
      });

      it.each([
        [
          'environment',
          { environment: unknownValue<BedEnvironment>('polytunnel') }
        ],
        ['bedType', { bedType: unknownValue<BedType>('raised-bed') }]
      ])(
        'refuses an unknown %s naming the field',
        (field, classification: Classification) => {
          const errors = invalidArgumentErrorsOf(() =>
            classifiedBed(classification)
          );

          expect(Object.keys(errors)).toEqual([field]);
        }
      );
    });

    describe('reclassify', () => {
      it.each<
        [
          string,
          Classification,
          BedClassificationChanges,
          Classification,
          boolean
        ]
      >([
        ['nothing held and nothing sent', {}, {}, {}, false],
        [
          'no environment kept when cleared',
          {},
          { environment: null },
          {},
          false
        ],
        [
          'outdoor set on a bed with no environment',
          {},
          { environment: 'outdoor' },
          { environment: 'outdoor' },
          true
        ],
        [
          'greenhouse set on a bed with no environment',
          {},
          { environment: 'greenhouse' },
          { environment: 'greenhouse' },
          true
        ],
        [
          'outdoor sent again',
          { environment: 'outdoor' },
          { environment: 'outdoor' },
          { environment: 'outdoor' },
          false
        ],
        [
          'outdoor cleared',
          { environment: 'outdoor' },
          { environment: null },
          {},
          true
        ],
        [
          'greenhouse replaced by indoor',
          { environment: 'greenhouse' },
          { environment: 'indoor' },
          { environment: 'indoor' },
          true
        ],
        [
          'greenhouse kept when omitted',
          { environment: 'greenhouse' },
          {},
          { environment: 'greenhouse' },
          false
        ],
        ['no type kept when cleared', {}, { bedType: null }, {}, false],
        [
          'in_ground set on a bed with no type',
          {},
          { bedType: 'in_ground' },
          { bedType: 'in_ground' },
          true
        ],
        [
          'raised_bed sent again',
          { bedType: 'raised_bed' },
          { bedType: 'raised_bed' },
          { bedType: 'raised_bed' },
          false
        ],
        [
          'raised_bed cleared',
          { bedType: 'raised_bed' },
          { bedType: null },
          {},
          true
        ],
        [
          'container replaced by seedbed',
          { bedType: 'container' },
          { bedType: 'seedbed' },
          { bedType: 'seedbed' },
          true
        ],
        [
          'container kept when omitted',
          { bedType: 'container' },
          {},
          { bedType: 'container' },
          false
        ],
        [
          'only the type replaced',
          { environment: 'indoor', bedType: 'seedbed' },
          { bedType: 'container' },
          { environment: 'indoor', bedType: 'container' },
          true
        ]
      ])('%s', (_, stored, changes, expected, changed) => {
        const target = classifiedBed(stored);

        target.reclassify(changes, 'editor', AT);

        expect(heldClassification(target)).toEqual(expected);
        expect(auditOf(target)).toEqual(changed ? AUDIT_REFRESHED : AUDIT_KEPT);
      });

      it.each<[string, BedClassificationChanges]>([
        [
          'environment',
          { environment: unknownValue<BedEnvironment>('polytunnel') }
        ],
        ['bedType', { bedType: unknownValue<BedType>('Raised_Bed') }]
      ])(
        'refuses an unknown %s and leaves the bed unchanged',
        (field, changes) => {
          const target = classifiedBed({
            environment: 'greenhouse',
            bedType: 'container'
          });

          const errors = invalidArgumentErrorsOf(() =>
            target.reclassify(changes, 'editor', AT)
          );

          expect(Object.keys(errors)).toEqual([field]);
          expect(heldClassification(target)).toEqual({
            environment: 'greenhouse',
            bedType: 'container'
          });
          expect(auditOf(target)).toEqual(AUDIT_KEPT);
        }
      );

      it('refuses to reclassify a deleted bed', () => {
        const target = classifiedBed();
        target.markAsDeleted('editor');

        expect(() =>
          target.reclassify({ environment: 'indoor' }, 'editor', AT)
        ).toThrow(DomainConflictException);
      });

      it('keeps both attributes through the other bed changes', () => {
        const target = classifiedBed({
          environment: 'greenhouse',
          bedType: 'container'
        });

        target.rename('Another name', 'editor', AT);
        target.reshape({ width: 150 }, 'editor', AT);
        target.relocate(
          '22222222-2222-4222-8222-222222222222',
          { latitude: 40.4168, longitude: -3.7038 },
          'editor',
          AT
        );
        target.place({ x: 10, y: 20 }, 90, undefined, 'editor', AT);
        target.unplace('editor', AT);

        expect(heldClassification(target)).toEqual({
          environment: 'greenhouse',
          bedType: 'container'
        });
      });
    });

    describe('isSeedbed', () => {
      const otherBedTypes = BED_TYPES.filter(
        (bedType) => bedType !== 'seedbed'
      );

      it('is true for a bed of type seedbed', () => {
        expect(classifiedBed({ bedType: 'seedbed' }).isSeedbed()).toBe(true);
      });

      it.each(otherBedTypes)('is false for a bed of type %s', (bedType) => {
        expect(classifiedBed({ bedType }).isSeedbed()).toBe(false);
      });

      it('is false for a bed with no type', () => {
        expect(classifiedBed().isSeedbed()).toBe(false);
      });

      it('is false once a seedbed loses its type', () => {
        const target = classifiedBed({ bedType: 'seedbed' });

        target.reclassify({ bedType: null }, 'editor', AT);

        expect(target.isSeedbed()).toBe(false);
      });

      it('is true once a garden bed is reclassified as a seedbed', () => {
        const target = classifiedBed({ bedType: 'in_ground' });

        target.reclassify({ bedType: 'seedbed' }, 'editor', AT);

        expect(target.isSeedbed()).toBe(true);
      });
    });
  });
});
