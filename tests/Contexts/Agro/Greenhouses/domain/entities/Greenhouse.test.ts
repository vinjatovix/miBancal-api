import { Greenhouse } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/entities/Greenhouse.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { GreenhouseFactory } from '../mothers/GreenhouseFactory.js';

const AT = new Date('2026-12-15T10:00:00.000Z');
const ACTOR = 'grower';

describe('Greenhouse', () => {
  it('is created unplaced as an active rectangle', () => {
    const greenhouse = GreenhouseFactory.create();

    expect(greenhouse.shape).toEqual({ kind: 'rectangle' });
    expect(greenhouse.position).toBeUndefined();
    expect(greenhouse.rotation).toBe(0);
    expect(greenhouse.status).toBe('active');
    expect(greenhouse.footprint()).toBeUndefined();
    expect(greenhouse.toPrimitives()).not.toHaveProperty('rotation');
  });

  it('survives a round trip through its primitives', () => {
    const greenhouse = GreenhouseFactory.placed({ rotation: 30 });
    const primitives = greenhouse.toPrimitives();

    expect(Greenhouse.fromPrimitives(primitives).toPrimitives()).toEqual(
      primitives
    );
  });

  it('keeps its audit data when nothing changes', () => {
    const greenhouse = GreenhouseFactory.placed();
    const before = greenhouse.metadata;

    greenhouse.rename(' North greenhouse ', ACTOR, AT);
    greenhouse.resize({ width: 600, height: 300 }, ACTOR, AT);
    greenhouse.place({ x: 0, y: 0 }, 0, ACTOR, AT);

    expect(greenhouse.metadata).toBe(before);
  });

  it('does nothing when an unplaced greenhouse is unplaced', () => {
    const greenhouse = GreenhouseFactory.create();
    const before = greenhouse.metadata;

    greenhouse.unplace(ACTOR, AT);

    expect(greenhouse.metadata).toBe(before);
  });

  it('records who renamed, resized and moved it', () => {
    const greenhouse = GreenhouseFactory.create();

    greenhouse.rename('South', ACTOR, AT);
    greenhouse.resize({ width: 800 }, ACTOR, AT);
    greenhouse.place({ x: 5, y: 6 }, 90, ACTOR, AT);

    expect(greenhouse.toPrimitives()).toMatchObject({
      name: 'South',
      width: 800,
      height: 300,
      position: { x: 5, y: 6 },
      rotation: 90
    });
    expect(greenhouse.metadata.updatedBy).toBe(ACTOR);
  });

  it('drops its rotation when it leaves the canvas', () => {
    const greenhouse = GreenhouseFactory.placed({ rotation: 45 });

    greenhouse.unplace(ACTOR, AT);

    expect(greenhouse.rotation).toBe(0);
    expect(greenhouse.toPrimitives()).not.toHaveProperty('position');
    expect(greenhouse.toPrimitives()).not.toHaveProperty('rotation');
  });

  it.each([
    [{ x: Number.NaN, y: 0 }, 0],
    [{ x: 0, y: 0 }, 1.5]
  ])('rejects the placement %j at %s degrees', (position, rotation) => {
    const greenhouse = GreenhouseFactory.create();

    expect(() => greenhouse.place(position, rotation, ACTOR, AT)).toThrow(
      InvalidArgumentException
    );
  });

  describe('shape', () => {
    const unsupportedShape = Object.assign(
      { kind: 'rectangle' as const },
      { kind: 'circle' }
    );

    it('rejects an unsupported shape on creation', () => {
      expect(() =>
        GreenhouseFactory.create({ shape: unsupportedShape })
      ).toThrow(InvalidArgumentException);
    });

    it('rejects an unsupported shape on resize', () => {
      const greenhouse = GreenhouseFactory.create();

      expect(() =>
        greenhouse.resize({ shape: unsupportedShape }, ACTOR, AT)
      ).toThrow(InvalidArgumentException);
    });
  });

  it('is marked deleted once', () => {
    const greenhouse = GreenhouseFactory.create();

    greenhouse.markAsDeleted(ACTOR, AT);

    expect(greenhouse.toPrimitives()).toMatchObject({
      status: 'deleted',
      deletedAt: AT.toISOString()
    });
    expect(() => greenhouse.markAsDeleted(ACTOR, AT)).toThrow(
      DomainConflictException
    );
  });

  it('cannot be changed once deleted', () => {
    const greenhouse = GreenhouseFactory.deleted();

    expect(() => greenhouse.rename('South', ACTOR, AT)).toThrow(
      DomainConflictException
    );
  });

  describe('touchesCanvas', () => {
    it.each([
      [
        'placed',
        GreenhouseFactory.create(),
        (g: Greenhouse) => g.place({ x: 1, y: 1 }, 0, ACTOR, AT)
      ],
      [
        'rotated',
        GreenhouseFactory.placed(),
        (g: Greenhouse) => g.place({ x: 0, y: 0 }, 90, ACTOR, AT)
      ],
      [
        'resized while placed',
        GreenhouseFactory.placed(),
        (g: Greenhouse) => g.resize({ height: 100 }, ACTOR, AT)
      ],
      [
        'unplaced',
        GreenhouseFactory.placed(),
        (g: Greenhouse) => g.unplace(ACTOR, AT)
      ]
    ])('is true when it is %s', (_case, greenhouse, mutate) => {
      const before = greenhouse.toPrimitives();

      mutate(greenhouse);

      expect(greenhouse.touchesCanvas(before)).toBe(true);
    });

    it.each([
      [
        'renamed',
        GreenhouseFactory.placed(),
        (g: Greenhouse) => g.rename('South', ACTOR, AT)
      ],
      [
        'resized while unplaced',
        GreenhouseFactory.create({ width: PositiveNumber.create(10) }),
        (g: Greenhouse) => g.resize({ width: 20 }, ACTOR, AT)
      ]
    ])('is false when it is %s', (_case, greenhouse, mutate) => {
      const before = greenhouse.toPrimitives();

      mutate(greenhouse);

      expect(greenhouse.touchesCanvas(before)).toBe(false);
    });
  });
});
