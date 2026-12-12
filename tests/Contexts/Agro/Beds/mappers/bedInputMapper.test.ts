import type { UpdateBedInput } from '../../../../../src/Contexts/Agro/Beds/application/useCases/interfaces/UpdateBedInput.js';
import { Bed } from '../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { bedInputMapper } from '../../../../../src/Contexts/Agro/Beds/mappers/bedInputMapper.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { CreateBedInputMother } from '../application/mothers/CreateBedInputMother.js';
import { UpdateBedInputMother } from '../application/mothers/UpdateBedInputMother.js';

describe('bedInputMapper', () => {
  describe('fromCreateInputToDomain', () => {
    it('should map create input to Bed domain entity', () => {
      const input = CreateBedInputMother.random();

      const bed = bedInputMapper.fromCreateInputToDomain(input, 'tester');

      expect(bed).toBeInstanceOf(Bed);
      expect(bed.id).toBe(input.id);
      expect(bed.userId).toBe(input.userId);
      expect(bed.locationId).toBe(input.locationId);
      expect(bed.name.value).toBe(input.name);
      expect(bed.width.value).toBe(input.width);
      expect(bed.height.value).toBe(input.height);
      expect(bed.depth.value).toBe(input.depth);
      expect(bed.isDeleted).toBe(false);
      expect(bed.deletedAt).toBeUndefined();
      expect(bed.metadata.createdBy).toBe('tester');
    });

    it('should create metadata correctly', () => {
      const input = CreateBedInputMother.random();

      const bed = bedInputMapper.fromCreateInputToDomain(input, 'john');

      expect(bed.metadata.createdAt).toBeInstanceOf(Date);
      expect(bed.metadata.updatedAt).toBeInstanceOf(Date);
      expect(bed.metadata.createdBy).toBe('john');
      expect(bed.metadata.updatedBy).toBe('john');
    });

    it('should throw if numeric values are invalid', () => {
      const input = CreateBedInputMother.random({ width: -1 });

      expect(() =>
        bedInputMapper.fromCreateInputToDomain(input, 'tester')
      ).toThrow();
    });

    it('should map creator geographic snapshot when provided', () => {
      const input = CreateBedInputMother.random();
      const geoSnapshot = {
        latitude: 40.4168,
        longitude: -3.7038
      };

      const bed = bedInputMapper.fromCreateInputToDomain(
        input,
        'tester',
        geoSnapshot
      );

      expect(bed.latitude).toBe(40.4168);
      expect(bed.longitude).toBe(-3.7038);
    });

    it('defaults the shape to a rectangle when the input has none', () => {
      const input = CreateBedInputMother.random();

      const bed = bedInputMapper.fromCreateInputToDomain(input, 'tester');

      expect(bed.shape).toEqual({ kind: 'rectangle' });
    });

    it('builds a round bed when the input asks for one', () => {
      const input = {
        ...CreateBedInputMother.random(),
        width: 40,
        height: 40,
        shape: { kind: 'circle' as const }
      };

      const bed = bedInputMapper.fromCreateInputToDomain(input, 'tester');

      expect(bed.shape).toEqual({ kind: 'circle' });
    });

    it('should leave geographic fields undefined when snapshot is omitted', () => {
      const input = CreateBedInputMother.random();

      const bed = bedInputMapper.fromCreateInputToDomain(input, 'tester');

      expect(bed.latitude).toBeUndefined();
      expect(bed.longitude).toBeUndefined();
    });
  });

  describe('toChanges', () => {
    it('maps { name, dimensions } for a full input', () => {
      const input = UpdateBedInputMother.random();
      const changes = bedInputMapper.toChanges(input);

      expect(changes.name).toBe(input.name);
      expect(changes.geometry.width).toBe(input.width);
      expect(changes.geometry.height).toBe(input.height);
      expect(changes.geometry.depth).toBe(input.depth);
    });

    it('carries only provided dimension fields', () => {
      const input: UpdateBedInput = { id: random.uuid(), width: 300 };
      const changes = bedInputMapper.toChanges(input);

      expect(changes.geometry.width).toBe(300);
      expect(changes.geometry.height).toBeUndefined();
      expect(changes.geometry.depth).toBeUndefined();
    });

    it('carries the shape together with the size', () => {
      const input: UpdateBedInput = {
        id: random.uuid(),
        shape: { kind: 'circle' },
        width: 40
      };
      const changes = bedInputMapper.toChanges(input);

      expect(changes.geometry).toEqual({
        shape: { kind: 'circle' },
        width: 40
      });
    });

    it('passes a zero width through without validation', () => {
      const input: UpdateBedInput = { id: random.uuid(), width: 0 };
      const changes = bedInputMapper.toChanges(input);

      expect(changes.geometry.width).toBe(0);
    });

    it('does not include id, userId, or plantInstances', () => {
      const input = UpdateBedInputMother.random();
      const changes = bedInputMapper.toChanges(input);

      expect(changes).not.toHaveProperty('id');
      expect(changes).not.toHaveProperty('userId');
      expect(changes).not.toHaveProperty('plantInstances');
    });
  });

  describe('bed name on create', () => {
    it('should store a padded name trimmed', () => {
      const input = CreateBedInputMother.random({ name: '  Raised bed  ' });

      const bed = bedInputMapper.fromCreateInputToDomain(input, 'tester');

      expect(bed.name.value).toBe('Raised bed');
    });

    it('should reject a blank name', () => {
      const input = CreateBedInputMother.random({ name: '   ' });

      const create = () =>
        bedInputMapper.fromCreateInputToDomain(input, 'tester');

      expect(create).toThrow(InvalidArgumentException);
    });
  });

  describe('environment and bed type', () => {
    it('should carry both attributes into the new bed', () => {
      const bed = bedInputMapper.fromCreateInputToDomain(
        CreateBedInputMother.classified(),
        'tester'
      );

      expect(bed.environment).toBe('greenhouse');
      expect(bed.bedType).toBe('container');
    });

    it('should create a bed holding neither when the input has none', () => {
      const bed = bedInputMapper.fromCreateInputToDomain(
        CreateBedInputMother.random(),
        'tester'
      );

      expect(bed.environment).toBeUndefined();
      expect(bed.bedType).toBeUndefined();
    });

    it('should always return a classification, empty when nothing was sent', () => {
      const changes = bedInputMapper.toChanges(
        UpdateBedInputMother.classificationOnly()
      );

      expect(changes.classification).toEqual({});
    });

    it('should carry a sent value and keep null as null', () => {
      const changes = bedInputMapper.toChanges(
        UpdateBedInputMother.classificationOnly({
          environment: 'indoor',
          bedType: null
        })
      );

      expect(changes.classification).toEqual({
        environment: 'indoor',
        bedType: null
      });
    });

    it('should leave out an attribute that was not sent', () => {
      const changes = bedInputMapper.toChanges(
        UpdateBedInputMother.classificationOnly({ bedType: 'seedbed' })
      );

      expect(changes.classification).toEqual({ bedType: 'seedbed' });
    });
  });
});
