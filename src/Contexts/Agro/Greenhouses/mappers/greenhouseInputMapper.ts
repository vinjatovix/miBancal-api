import { createUserId } from '../../../Auth/domain/UserId.js';
import { Metadata } from '../../../shared/domain/valueObject/Metadata.js';
import { PositiveNumber } from '../../../shared/domain/valueObject/PositiveNumber.js';
import type { CreateGreenhouseInput } from '../application/useCases/interfaces/CreateGreenhouseInput.js';
import type { UpdateGreenhouseInput } from '../application/useCases/interfaces/UpdateGreenhouseInput.js';
import { Greenhouse } from '../domain/entities/Greenhouse.js';
import type { GreenhouseSizeChanges } from '../domain/entities/types/GreenhouseChanges.js';
import { createGreenhouseId } from '../domain/GreenhouseId.js';
import { GreenhouseName } from '../domain/GreenhouseName.js';
import type { GreenhouseInputMapper } from './interfaces/GreenhouseInputMapper.js';

export const greenhouseInputMapper: GreenhouseInputMapper = {
  fromCreateInputToDomain(
    input: CreateGreenhouseInput,
    user: string
  ): Greenhouse {
    return Greenhouse.create({
      id: createGreenhouseId(input.id),
      userId: createUserId(input.userId),
      locationId: input.locationId,
      name: new GreenhouseName(input.name),
      width: PositiveNumber.create(input.width),
      height: PositiveNumber.create(input.height),
      ...(input.shape !== undefined && { shape: input.shape }),
      position: input.position ?? undefined,
      rotation: input.rotation,
      metadata: Metadata.create(user)
    });
  },

  toSizeChanges({
    width,
    height,
    shape
  }: UpdateGreenhouseInput): GreenhouseSizeChanges {
    return {
      ...(width !== undefined && { width }),
      ...(height !== undefined && { height }),
      ...(shape !== undefined && { shape })
    };
  }
};
