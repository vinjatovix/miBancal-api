import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type { GreenhousePrimitives } from '../../domain/entities/types/GreenhousePrimitives.js';

export interface GreenhouseDomainMapper {
  toPrimitives(greenhouse: Greenhouse): GreenhousePrimitives;
  fromPrimitives(primitives: GreenhousePrimitives): Greenhouse;
}
