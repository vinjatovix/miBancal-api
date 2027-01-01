import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedHandover } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedHandover.js';
import type { BedProps } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedProps.js';
import { bedDomainMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedFactory } from '../mothers/BedFactory.js';

const AT = new Date('2026-05-20T10:00:00.000Z');

const handoverTo = (geo: BedHandover['geo'] = null): BedHandover => ({
  receiverId: randomUserId(),
  locationId: random.uuid(),
  geo
});

const placedContainer = (overrides: Partial<BedProps> = {}) =>
  BedFactory.create({
    bedType: 'container',
    environment: 'indoor',
    position: { x: 10, y: 20 },
    rotation: 90,
    netOrientation: 90,
    latitude: 1,
    longitude: 2,
    version: 4,
    ...overrides
  });

const refusalOf = (bed: Bed): unknown => {
  try {
    return bed.handOverTo(handoverTo(), 'marta', AT);
  } catch (error) {
    return error;
  }
};

describe('Handing over a bed', () => {
  it.each(['container', 'seedbed'] as const)(
    'gives the receiver a new unplaced %s with the same name, shape and size',
    (bedType) => {
      const bed = placedContainer({ bedType, shape: { kind: 'rectangle' } });
      const handover = handoverTo({ latitude: 42.5, longitude: -8.1 });

      const arrived = bed.handOverTo(handover, 'marta', AT);

      const { id, metadata, ...rest } = bedDomainMapper.toPrimitives(arrived);
      const { name, width, height, depth, shape } =
        bedDomainMapper.toPrimitives(bed);
      expect(id).not.toBe(bed.id);
      expect(metadata).toMatchObject({
        createdBy: 'marta',
        updatedBy: 'marta'
      });
      expect(arrived.metadata.createdAt).toEqual(AT);
      expect(rest).toEqual({
        userId: handover.receiverId,
        locationId: handover.locationId,
        name,
        width,
        height,
        depth,
        shape,
        bedType,
        environment: 'indoor',
        latitude: 42.5,
        longitude: -8.1,
        deleted: false,
        version: 0
      });
    }
  );

  it('has no coordinates in a garden without them', () => {
    const arrived = placedContainer().handOverTo(handoverTo(), 'marta', AT);

    expect(arrived.latitude).toBeUndefined();
    expect(arrived.longitude).toBeUndefined();
  });

  it.each([
    ['greenhouse', 'outdoor'],
    ['outdoor', 'outdoor'],
    ['indoor', 'indoor'],
    [undefined, undefined]
  ] as const)('arrives from %s as %s', (environment, arrival) => {
    const bed = BedFactory.create({
      bedType: 'container',
      ...(environment !== undefined && { environment })
    });

    expect(bed.handOverTo(handoverTo(), 'marta', AT).environment).toBe(arrival);
  });

  it('does not change the bed of the giver nor announce anything', () => {
    const bed = placedContainer();
    const before = bedDomainMapper.toPrimitives(bed);

    const arrived = bed.handOverTo(handoverTo(), 'marta', AT);

    expect(bedDomainMapper.toPrimitives(bed)).toEqual(before);
    expect(bed.pullDomainEvents()).toEqual([]);
    expect(arrived.pullDomainEvents()).toEqual([]);
  });

  it.each([
    ['of a raised bed', { bedType: 'raised_bed' }],
    ['of a bed in the ground', { bedType: 'in_ground' }],
    ['of a bed without a type', {}],
    [
      'of a fixed bed without a location',
      { bedType: 'in_ground', locationId: null }
    ]
  ] as const)('refuses the handover %s', (_label, props) => {
    const bed = BedFactory.create(props);
    const refusal = refusalOf(bed);

    expect(refusal).toBeInstanceOf(DomainConflictException);
    expect((refusal as DomainConflictException).errors).toEqual({
      conflictType: 'immovableBedType',
      bedId: bed.id,
      ...('bedType' in props && { bedType: props.bedType })
    });
  });

  it('refuses the handover of a deleted bed', () => {
    const bed = BedFactory.randomDeleted({ bedType: 'container' });

    expect(() => bed.handOverTo(handoverTo(), 'marta', AT)).toThrow(
      DomainConflictException
    );
  });
});
