import { describe, expect, it } from '@jest/globals';
import { Binary } from 'bson';

import { seedLotDomainMapper } from '../../../../../src/Contexts/Agro/SeedLots/mappers/seedLotDomainMapper.js';
import { seedLotInputMapper } from '../../../../../src/Contexts/Agro/SeedLots/mappers/seedLotInputMapper.js';
import { seedLotPersistenceMapper } from '../../../../../src/Contexts/Agro/SeedLots/mappers/seedLotPersistenceMapper.js';
import { invalidArgumentErrorsOf } from '../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { SeedLotFactory } from '../domain/mothers/SeedLotFactory.js';

describe('seed lot mappers', () => {
  describe('seedLotPersistenceMapper', () => {
    it('stores the ids as Mongo UUIDs and the days as YYYY-MM-DD text', () => {
      const document = seedLotPersistenceMapper.toMongoDocument(
        SeedLotFactory.full()
      );

      expect(document._id).toBeInstanceOf(Binary);
      expect(document.userId).toBeInstanceOf(Binary);
      expect(document.plantId).toBeInstanceOf(Binary);
      expect(document).toMatchObject({
        purchasedAt: '2026-02-14',
        harvestedAt: '2025-09-01',
        expiresAt: '2028-12-31'
      });
    });

    it('leaves unset optional fields out of the document, never null', () => {
      const document = seedLotPersistenceMapper.toMongoDocument(
        SeedLotFactory.create()
      );

      for (const field of [
        'variety',
        'supplier',
        'purchasedAt',
        'harvestedAt',
        'expiresAt',
        'season',
        'notes',
        'deletedAt'
      ]) {
        expect(document).not.toHaveProperty(field);
      }
      expect(Object.values(document)).not.toContain(null);
    });

    it.each([
      ['a live', SeedLotFactory.full],
      ['a deleted', SeedLotFactory.deleted]
    ])('loads back %s lot it stored', (_state, build) => {
      const seedLot = build();

      const loaded = seedLotPersistenceMapper.fromMongoDocument(
        seedLotPersistenceMapper.toMongoDocument(seedLot)
      );

      expect(loaded.toPrimitives()).toEqual(seedLot.toPrimitives());
    });
  });

  describe('seedLotDomainMapper', () => {
    it('round-trips a lot through its primitives', () => {
      const seedLot = SeedLotFactory.full();

      const loaded = seedLotDomainMapper.fromPrimitives(
        seedLotDomainMapper.toPrimitives(seedLot)
      );

      expect(loaded.toPrimitives()).toEqual(seedLot.toPrimitives());
    });
  });

  describe('seedLotInputMapper', () => {
    it('builds a new lot at version 0 from the creation input', () => {
      const input = SeedLotFactory.createInput({ expiresAt: '2028-12-31' });

      const seedLot = seedLotInputMapper.fromCreateInputToDomain(input, 'ana');

      expect(seedLot.toPrimitives()).toMatchObject({
        id: input.id,
        plantId: input.plantId,
        origin: 'purchased',
        expiresAt: '2028-12-31',
        status: 'active',
        version: 0
      });
    });

    it('refuses a day that is not a real calendar day on its field', () => {
      const errors = invalidArgumentErrorsOf(() =>
        seedLotInputMapper.fromCreateInputToDomain(
          SeedLotFactory.createInput({ purchasedAt: '2026-02-30' }),
          'ana'
        )
      );

      expect(errors).toHaveProperty('purchasedAt');
    });

    it('turns only the sent fields into changes, keeping null as a clear', () => {
      const seedLot = SeedLotFactory.full();

      const changes = seedLotInputMapper.toChanges(
        SeedLotFactory.updateInput(seedLot, {
          supplier: null,
          expiresAt: '2029-06-30',
          purchasedAt: null
        })
      );

      expect(changes.supplier).toBeNull();
      expect(changes.purchasedAt).toBeNull();
      expect(changes.expiresAt?.toString()).toBe('2029-06-30');
      expect(Object.keys(changes)).toHaveLength(3);
    });
  });
});
