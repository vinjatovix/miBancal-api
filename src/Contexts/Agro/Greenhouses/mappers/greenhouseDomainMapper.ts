import { Greenhouse } from '../domain/entities/Greenhouse.js';
import type { GreenhousePrimitives } from '../domain/entities/types/GreenhousePrimitives.js';
import type { GreenhouseDomainMapper } from './interfaces/GreenhouseDomainMapper.js';

export const greenhouseDomainMapper: GreenhouseDomainMapper = {
  toPrimitives(greenhouse: Greenhouse): GreenhousePrimitives {
    return greenhouse.toPrimitives();
  },

  fromPrimitives(primitives: GreenhousePrimitives): Greenhouse {
    return Greenhouse.fromPrimitives(primitives);
  }
};
