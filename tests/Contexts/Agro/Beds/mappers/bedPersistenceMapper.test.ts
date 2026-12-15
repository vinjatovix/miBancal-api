import type { BedEnvironment } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import { bedPersistenceMapper } from '../../../../../src/Contexts/Agro/Beds/mappers/bedPersistenceMapper.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { BedFactory } from '../domain/mothers/BedFactory.js';

describe('bedPersistenceMapper', () => {
  describe('toMongoDocument', () => {
    it('should map Bed to mongo document correctly', () => {
      const bed = BedFactory.create();

      const document = bedPersistenceMapper.toMongoDocument(bed);

      expect(document.name).toBe(bed.name.value);

      expect(document.width).toBe(bed.width.value);
      expect(document.height).toBe(bed.height.value);
      expect(document.depth).toBe(bed.depth.value);
      expect(document.locationId).toBeDefined();

      expect(document.deleted).toBe(bed.isDeleted);

      expect(document.metadata).toEqual(bed.metadata.toPrimitives());
    });

    it('should map ids as mongo binary uuids', () => {
      const bed = BedFactory.create();

      const document = bedPersistenceMapper.toMongoDocument(bed);

      expect(document._id).toBeDefined();
      expect(document.userId).toBeDefined();
    });

    it('should include deletedAt when present', () => {
      const bed = BedFactory.randomDeleted();

      const document = bedPersistenceMapper.toMongoDocument(bed);

      expect(document.deletedAt).toBeDefined();
      expect(typeof document.deletedAt).toBe('string');
    });

    it('should omit deletedAt when absent', () => {
      const bed = BedFactory.create();

      const document = bedPersistenceMapper.toMongoDocument(bed);

      expect(document.deletedAt).toBeUndefined();
    });

    it('should include geographic fields when present', () => {
      const bed = BedFactory.create({
        latitude: 40.4168,
        longitude: -3.7038
      });

      const document = bedPersistenceMapper.toMongoDocument(bed);

      expect(document.latitude).toBe(40.4168);
      expect(document.longitude).toBe(-3.7038);
    });

    it('should omit geographic fields when absent', () => {
      const bed = BedFactory.create();

      const document = bedPersistenceMapper.toMongoDocument(bed);

      expect(document.latitude).toBeUndefined();
      expect(document.longitude).toBeUndefined();
    });
  });

  describe('fromMongoDocument', () => {
    it('should map mongo document to Bed correctly', () => {
      const original = BedFactory.create();

      const document = bedPersistenceMapper.toMongoDocument(original);

      const bed = bedPersistenceMapper.fromMongoDocument(document);

      expect(bed.id).toBe(original.id);
      expect(bed.userId).toBe(original.userId);

      expect(bed.name.value).toBe(original.name.value);

      expect(bed.width.value).toBe(original.width.value);
      expect(bed.height.value).toBe(original.height.value);
      expect(bed.depth.value).toBe(original.depth.value);
      expect(bed.locationId).toBe(original.locationId);

      expect(bed.isDeleted).toBe(original.isDeleted);
    });

    it('should default locationId to null when missing from legacy mongo document', () => {
      const original = BedFactory.create();
      const document = bedPersistenceMapper.toMongoDocument(original);
      const { locationId: _locationId, ...legacyDocument } = document;

      const bed = bedPersistenceMapper.fromMongoDocument(legacyDocument);

      expect(bed.locationId).toBeNull();
    });

    it('should map geographic fields from mongo document correctly', () => {
      const original = BedFactory.create({
        latitude: 40.4168,
        longitude: -3.7038
      });

      const document = bedPersistenceMapper.toMongoDocument(original);
      const bed = bedPersistenceMapper.fromMongoDocument(document);

      expect(bed.latitude).toBe(40.4168);
      expect(bed.longitude).toBe(-3.7038);
    });

    it('should leave geographic fields undefined when absent in mongo document', () => {
      const original = BedFactory.create();

      const document = bedPersistenceMapper.toMongoDocument(original);
      const bed = bedPersistenceMapper.fromMongoDocument(document);

      expect(bed.latitude).toBeUndefined();
      expect(bed.longitude).toBeUndefined();
    });

    it('should round-trip the version', () => {
      const original = BedFactory.create({ version: 3 });

      const document = bedPersistenceMapper.toMongoDocument(original);
      const bed = bedPersistenceMapper.fromMongoDocument(document);

      expect(document.version).toBe(3);
      expect(bed.version).toBe(3);
    });

    it('should restore deletedAt correctly', () => {
      const original = BedFactory.randomDeleted();

      const document = bedPersistenceMapper.toMongoDocument(original);

      const bed = bedPersistenceMapper.fromMongoDocument(document);

      expect(bed.deletedAt).toBeInstanceOf(Date);
      expect(bed.isDeleted).toBe(true);
    });

    it('should be reversible', () => {
      const original = BedFactory.randomDeleted();

      const document = bedPersistenceMapper.toMongoDocument(original);

      const restored = bedPersistenceMapper.fromMongoDocument(document);

      const restoredDocument = bedPersistenceMapper.toMongoDocument(restored);

      expect(restoredDocument).toMatchObject(document);
    });
  });

  describe('bed name', () => {
    it('should reject a stored blank name', () => {
      const document = {
        ...bedPersistenceMapper.toMongoDocument(BedFactory.create()),
        name: ''
      };

      const load = () => bedPersistenceMapper.fromMongoDocument(document);

      expect(load).toThrow(InvalidArgumentException);
    });
  });

  describe('environment and bed type', () => {
    const unknownValue = <T>(value: string): T => value as unknown as T;

    it('should round-trip both attributes', () => {
      const original = BedFactory.create({
        environment: 'indoor',
        bedType: 'seedbed'
      });

      const document = bedPersistenceMapper.toMongoDocument(original);
      const restored = bedPersistenceMapper.fromMongoDocument(document);

      expect(document).toMatchObject({
        environment: 'indoor',
        bedType: 'seedbed'
      });
      expect(restored.environment).toBe('indoor');
      expect(restored.bedType).toBe('seedbed');
    });

    it('should leave both keys out of the document for a bed holding neither', () => {
      const document = bedPersistenceMapper.toMongoDocument(
        BedFactory.create()
      );

      expect(document).not.toHaveProperty('environment');
      expect(document).not.toHaveProperty('bedType');
    });

    it('should reject a stored unknown environment', () => {
      const document = {
        ...bedPersistenceMapper.toMongoDocument(BedFactory.create()),
        environment: unknownValue<BedEnvironment>('polytunnel')
      };

      const load = () => bedPersistenceMapper.fromMongoDocument(document);

      expect(load).toThrow(InvalidArgumentException);
    });
  });
});
