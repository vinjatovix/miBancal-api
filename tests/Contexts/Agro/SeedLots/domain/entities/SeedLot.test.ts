import { SeedLot } from '../../../../../../src/Contexts/Agro/SeedLots/domain/entities/SeedLot.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { SeedLotFactory } from '../mothers/SeedLotFactory.js';

const ACTOR = 'grower';
const LATER = new Date('2030-01-01T10:00:00.000Z');

const day = (value: string, field = 'purchasedAt'): CalendarDate =>
  CalendarDate.parse(value, field);

const expectRefusedOn = (action: () => unknown, field: string): void => {
  expect(invalidArgumentErrorsOf(action)).toHaveProperty(field);
};

describe('SeedLot', () => {
  describe('create', () => {
    it('keeps every field of a complete packet', () => {
      const primitives = SeedLotFactory.full().toPrimitives();

      expect(primitives).toMatchObject({
        variety: 'Maravilla de las cuatro estaciones',
        origin: 'purchased',
        supplier: 'Vivero del barrio',
        purchasedAt: '2026-02-14',
        harvestedAt: '2025-09-01',
        expiresAt: '2028-12-31',
        season: '2026',
        notes: 'Sobre abierto en marzo',
        status: 'active',
        version: 0
      });
    });

    it('trims text fields before keeping them', () => {
      const primitives = SeedLotFactory.create({
        variety: '  Romana  ',
        supplier: ' Vivero ',
        season: ' 2026 ',
        notes: ' abierto '
      }).toPrimitives();

      expect(primitives).toMatchObject({
        variety: 'Romana',
        supplier: 'Vivero',
        season: '2026',
        notes: 'abierto'
      });
    });

    it('leaves out the optional fields that were not given', () => {
      const primitives = SeedLotFactory.create().toPrimitives();

      expect(Object.keys(primitives)).toHaveLength(7);
      expect(primitives).toMatchObject({
        origin: 'purchased',
        status: 'active',
        version: 0
      });
      for (const field of ['id', 'userId', 'plantId', 'metadata']) {
        expect(primitives).toHaveProperty(field);
      }
    });

    it('never exposes a quantity of any kind', () => {
      const keys = Object.keys(SeedLotFactory.full().toPrimitives());

      expect(keys.some((key) => /quantity|stock|remaining/i.test(key))).toBe(
        false
      );
    });

    it.each([
      ['variety', { variety: '   ' }],
      ['variety', { variety: 'x'.repeat(101) }],
      ['supplier', { supplier: '' }],
      ['supplier', { supplier: 'x'.repeat(101) }],
      ['season', { season: ' ' }],
      ['season', { season: 'x'.repeat(51) }],
      ['notes', { notes: 'x'.repeat(1001) }]
    ])('refuses a %s of the wrong length', (field, overrides) => {
      expectRefusedOn(() => SeedLotFactory.create(overrides), field);
    });

    it('refuses an origin that is not purchased, own or exchange', () => {
      expectRefusedOn(
        () =>
          SeedLotFactory.create({
            origin: 'gift' as unknown as SeedLot['origin']
          }),
        'origin'
      );
    });

    it.each(['own', 'exchange'] as const)('accepts the origin %s', (origin) => {
      expect(SeedLotFactory.create({ origin }).origin).toBe(origin);
    });

    it.each([
      ['a deleted lot without its deletion instant', { status: 'deleted' }],
      ['a live lot with a deletion instant', { deletedAt: LATER }]
    ] as const)('refuses %s', (_case, overrides) => {
      expect(() => SeedLotFactory.create(overrides)).toThrow(
        InvalidArgumentException
      );
    });
  });

  describe('updateDetails', () => {
    it('changes only the fields sent and keeps the others', () => {
      const seedLot = SeedLotFactory.full();

      seedLot.updateDetails(
        { supplier: 'Otro vivero', expiresAt: day('2029-06-30', 'expiresAt') },
        ACTOR,
        LATER
      );

      expect(seedLot.toPrimitives()).toMatchObject({
        variety: 'Maravilla de las cuatro estaciones',
        supplier: 'Otro vivero',
        expiresAt: '2029-06-30',
        purchasedAt: '2026-02-14'
      });
    });

    it('clears an optional field sent as null', () => {
      const seedLot = SeedLotFactory.full();

      seedLot.updateDetails(
        { supplier: null, purchasedAt: null, notes: null },
        ACTOR,
        LATER
      );

      const primitives = seedLot.toPrimitives();
      expect(primitives).not.toHaveProperty('supplier');
      expect(primitives).not.toHaveProperty('purchasedAt');
      expect(primitives).not.toHaveProperty('notes');
    });

    it('changes the origin', () => {
      const seedLot = SeedLotFactory.create();

      seedLot.updateDetails({ origin: 'own' }, ACTOR, LATER);

      expect(seedLot.origin).toBe('own');
    });

    it('records who changed the lot and when, in memory', () => {
      const seedLot = SeedLotFactory.create();

      seedLot.updateDetails({ variety: 'Romana' }, ACTOR, LATER);

      expect(seedLot.metadata.toPrimitives()).toMatchObject({
        updatedBy: ACTOR,
        updatedAt: LATER
      });
    });

    it('leaves the audit data untouched when nothing changes', () => {
      const seedLot = SeedLotFactory.full();
      const before = seedLot.toPrimitives();

      seedLot.updateDetails(
        { supplier: '  Vivero del barrio ', origin: 'purchased' },
        ACTOR,
        LATER
      );

      expect(seedLot.toPrimitives()).toEqual(before);
    });

    it('validates the changed text the same way as on creation', () => {
      const seedLot = SeedLotFactory.create();

      expectRefusedOn(
        () => seedLot.updateDetails({ season: 'x'.repeat(51) }, ACTOR, LATER),
        'season'
      );
    });

    it('refuses any change on a deleted lot', () => {
      const seedLot = SeedLotFactory.deleted();

      expect(() =>
        seedLot.updateDetails({ variety: 'Romana' }, ACTOR, LATER)
      ).toThrow(DomainConflictException);
    });
  });

  describe('markAsDeleted', () => {
    it('marks the lot as deleted and records when', () => {
      const seedLot = SeedLotFactory.create();

      seedLot.markAsDeleted(ACTOR, LATER);

      expect(seedLot.isDeleted()).toBe(true);
      expect(seedLot.toPrimitives()).toMatchObject({
        status: 'deleted',
        deletedAt: LATER.toISOString()
      });
    });

    it('refuses to delete a lot twice', () => {
      const seedLot = SeedLotFactory.deleted();

      expect(() => seedLot.markAsDeleted(ACTOR, LATER)).toThrow(
        DomainConflictException
      );
    });
  });

  describe('primitives', () => {
    it('loads back the same lot it was saved as', () => {
      const seedLot = SeedLotFactory.full();

      expect(
        SeedLot.fromPrimitives(seedLot.toPrimitives()).toPrimitives()
      ).toEqual(seedLot.toPrimitives());
    });
  });
});
