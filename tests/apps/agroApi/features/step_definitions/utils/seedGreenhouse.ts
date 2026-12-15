import type { GreenhouseProps } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/entities/types/GreenhouseProps.js';
import { GreenhouseName } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/GreenhouseName.js';
import type { GreenhouseRepository } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { GreenhouseFactory } from '../../../../../Contexts/Agro/Greenhouses/domain/mothers/GreenhouseFactory.js';
import { suite, type SuiteRole } from './suite.js';
import type { AgroWorld } from './world.js';

type GreenhouseSeed = {
  name: string;
  locationId: string;
  size?: { width: number; height: number };
  position?: { x: number; y: number };
  rotation?: number;
  deleted?: boolean;
  owner?: SuiteRole;
};

export const seedGreenhouse = async (
  world: AgroWorld,
  {
    name,
    locationId,
    size,
    position,
    rotation = 0,
    deleted,
    owner = 'user'
  }: GreenhouseSeed
): Promise<void> => {
  const overrides: Partial<GreenhouseProps> = {
    userId: createUserId(suite().ids[owner]),
    locationId,
    name: new GreenhouseName(name),
    ...(size && {
      width: PositiveNumber.create(size.width),
      height: PositiveNumber.create(size.height)
    }),
    ...(position && { position, rotation })
  };
  const greenhouse = deleted
    ? GreenhouseFactory.deleted(overrides)
    : GreenhouseFactory.create(overrides);

  await suite()
    .container.resolve<GreenhouseRepository>('greenhouseRepository')
    .create(greenhouse);
  world.namedIds.set(name, greenhouse.id);
};
