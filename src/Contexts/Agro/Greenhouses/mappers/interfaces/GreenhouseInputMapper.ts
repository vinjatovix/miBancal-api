import type { CreateGreenhouseInput } from '../../application/useCases/interfaces/CreateGreenhouseInput.js';
import type { UpdateGreenhouseInput } from '../../application/useCases/interfaces/UpdateGreenhouseInput.js';
import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type { GreenhouseSizeChanges } from '../../domain/entities/types/GreenhouseChanges.js';

export interface GreenhouseInputMapper {
  fromCreateInputToDomain(
    input: CreateGreenhouseInput,
    user: string
  ): Greenhouse;
  toSizeChanges(input: UpdateGreenhouseInput): GreenhouseSizeChanges;
}
