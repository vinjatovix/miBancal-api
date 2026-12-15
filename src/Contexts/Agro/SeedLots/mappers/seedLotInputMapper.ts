import { CalendarDate } from '../../../../shared/domain/value-objects/index.js';
import { createUserId } from '../../../Auth/domain/UserId.js';
import { Metadata } from '../../../shared/domain/valueObject/Metadata.js';
import { createPlantId } from '../../Plants/domain/PlantId.js';
import type { CreateSeedLotInput } from '../application/useCases/interfaces/CreateSeedLotInput.js';
import type { UpdateSeedLotInput } from '../application/useCases/interfaces/UpdateSeedLotInput.js';
import { SeedLot } from '../domain/entities/SeedLot.js';
import type { SeedLotChanges } from '../domain/entities/types/SeedLotChanges.js';
import { createSeedLotId } from '../domain/SeedLotId.js';
import type { SeedLotInputMapper } from './interfaces/SeedLotInputMapper.js';

type DayField = 'purchasedAt' | 'harvestedAt' | 'expiresAt';

const DAY_FIELDS: readonly DayField[] = [
  'purchasedAt',
  'harvestedAt',
  'expiresAt'
];

const dayOf = (
  value: string | undefined,
  field: DayField
): CalendarDate | undefined =>
  value === undefined ? undefined : CalendarDate.parse(value, field);

const dayChangeOf = (
  value: string | null | undefined,
  field: DayField
): CalendarDate | null | undefined =>
  value === null ? null : dayOf(value, field);

export const seedLotInputMapper: SeedLotInputMapper = {
  fromCreateInputToDomain(input: CreateSeedLotInput, user: string): SeedLot {
    return SeedLot.create({
      id: createSeedLotId(input.id),
      userId: createUserId(input.userId),
      plantId: createPlantId(input.plantId),
      variety: input.variety,
      origin: input.origin,
      supplier: input.supplier,
      purchasedAt: dayOf(input.purchasedAt, 'purchasedAt'),
      harvestedAt: dayOf(input.harvestedAt, 'harvestedAt'),
      expiresAt: dayOf(input.expiresAt, 'expiresAt'),
      season: input.season,
      notes: input.notes,
      metadata: Metadata.create(user)
    });
  },

  toChanges(input: UpdateSeedLotInput): SeedLotChanges {
    const changes: SeedLotChanges = {};

    if (input.variety !== undefined) changes.variety = input.variety;
    if (input.origin !== undefined) changes.origin = input.origin;
    if (input.supplier !== undefined) changes.supplier = input.supplier;
    if (input.season !== undefined) changes.season = input.season;
    if (input.notes !== undefined) changes.notes = input.notes;

    for (const field of DAY_FIELDS) {
      const value = input[field];
      if (value !== undefined) changes[field] = dayChangeOf(value, field);
    }

    return changes;
  }
};
