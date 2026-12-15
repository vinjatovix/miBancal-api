import { Greenhouse } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/entities/Greenhouse.js';
import type { GreenhouseProps } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/entities/types/GreenhouseProps.js';
import { randomGreenhouseId } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/GreenhouseId.js';
import { GreenhouseName } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/GreenhouseName.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { random } from '../../../../shared/fixtures/random.js';

const USER = 'test-grower';

export const GreenhouseFactory = {
  props: (overrides: Partial<GreenhouseProps> = {}): GreenhouseProps => ({
    id: randomGreenhouseId(),
    userId: randomUserId(),
    locationId: random.uuid(),
    name: new GreenhouseName('North greenhouse'),
    width: PositiveNumber.create(600),
    height: PositiveNumber.create(300),
    metadata: Metadata.create(USER),
    ...overrides
  }),

  create: (overrides: Partial<GreenhouseProps> = {}): Greenhouse =>
    Greenhouse.create(GreenhouseFactory.props(overrides)),

  placed: (overrides: Partial<GreenhouseProps> = {}): Greenhouse =>
    GreenhouseFactory.create({
      position: { x: 0, y: 0 },
      rotation: 0,
      ...overrides
    }),

  deleted: (overrides: Partial<GreenhouseProps> = {}): Greenhouse =>
    GreenhouseFactory.create({
      status: 'deleted',
      deletedAt: new Date(),
      ...overrides
    })
};
