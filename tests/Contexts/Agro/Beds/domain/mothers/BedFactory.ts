import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { BedName } from '../../../../../../src/Contexts/Agro/Beds/domain/BedName.js';
import { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedProps } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedProps.js';
import { RECTANGLE_SHAPE } from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedShape.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  createUserId,
  randomUserId
} from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { random } from '../../../../shared/fixtures/random.js';

type BedOverrides = Partial<BedProps>;

function baseBed(overrides: BedOverrides = {}): BedProps {
  const defaults: BedProps = {
    id: randomBedId(),
    userId: randomUserId(),
    locationId: random.uuid(),
    name: new BedName(`Bed ${random.integer({ min: 1, max: 100 })}`),
    width: PositiveNumber.create(100),
    height: PositiveNumber.create(200),
    depth: PositiveNumber.create(30),
    shape: RECTANGLE_SHAPE,
    metadata: Metadata.create('test'),
    deleted: false
  };

  return { ...defaults, ...overrides };
}

function randomSize() {
  return {
    width: PositiveNumber.create(random.integer({ min: 100, max: 500 })),
    height: PositiveNumber.create(random.integer({ min: 100, max: 500 })),
    depth: PositiveNumber.create(random.integer({ min: 20, max: 50 }))
  };
}

function randomName() {
  return new BedName(`Bed ${random.integer({ min: 1, max: 100 })}`);
}

export class BedFactory {
  static create(overrides: BedOverrides = {}): Bed {
    return new Bed(baseBed(overrides));
  }

  static circle(diameter: number, overrides: BedOverrides = {}): Bed {
    return new Bed(
      baseBed({
        width: PositiveNumber.create(diameter),
        height: PositiveNumber.create(diameter),
        shape: { kind: 'circle' },
        ...overrides
      })
    );
  }

  static random(): Bed {
    return Bed.create({
      ...baseBed(),
      ...randomSize(),
      name: randomName(),
      metadata: Metadata.create('test-user'),
      deleted: false
    });
  }

  static randomDeleted(overrides: BedOverrides = {}): Bed {
    return Bed.create({
      ...baseBed(),
      ...randomSize(),
      name: randomName(),
      metadata: Metadata.create('test-user'),
      deleted: true,
      deletedAt: new Date(),
      ...overrides
    });
  }

  static fromUser(user: UserSessionInfo, overrides: BedOverrides = {}): Bed {
    return Bed.create({
      ...baseBed(),
      ...randomSize(),
      id: randomBedId(),
      userId: createUserId(user.id),
      name: randomName(),
      metadata: Metadata.create(user.username),
      deleted: false,
      ...overrides
    });
  }
}
