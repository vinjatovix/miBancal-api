import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type { CreateSeedLotInput } from '../../../../../../src/Contexts/Agro/SeedLots/application/useCases/interfaces/CreateSeedLotInput.js';
import type { UpdateSeedLotInput } from '../../../../../../src/Contexts/Agro/SeedLots/application/useCases/interfaces/UpdateSeedLotInput.js';
import { SeedLot } from '../../../../../../src/Contexts/Agro/SeedLots/domain/entities/SeedLot.js';
import type { SeedLotProps } from '../../../../../../src/Contexts/Agro/SeedLots/domain/entities/types/index.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';
import { random } from '../../../../shared/fixtures/random.js';

const USER = 'test-grower';

export const SeedLotFactory = {
  props: (overrides: Partial<SeedLotProps> = {}): SeedLotProps => ({
    id: randomSeedLotId(),
    userId: randomUserId(),
    plantId: randomPlantId(),
    origin: 'purchased',
    metadata: Metadata.create(USER),
    ...overrides
  }),

  create: (overrides: Partial<SeedLotProps> = {}): SeedLot =>
    SeedLot.create(SeedLotFactory.props(overrides)),

  completeDetails: (): Partial<SeedLotProps> => ({
    variety: 'Maravilla de las cuatro estaciones',
    supplier: 'Vivero del barrio',
    purchasedAt: CalendarDate.parse('2026-02-14', 'purchasedAt'),
    harvestedAt: CalendarDate.parse('2025-09-01', 'harvestedAt'),
    expiresAt: CalendarDate.parse('2028-12-31', 'expiresAt'),
    season: '2026',
    notes: 'Sobre abierto en marzo'
  }),

  full: (overrides: Partial<SeedLotProps> = {}): SeedLot =>
    SeedLot.create(
      SeedLotFactory.props({
        ...SeedLotFactory.completeDetails(),
        ...overrides
      })
    ),

  deleted: (overrides: Partial<SeedLotProps> = {}): SeedLot =>
    SeedLot.create(
      SeedLotFactory.props({
        status: 'deleted',
        deletedAt: new Date(),
        ...overrides
      })
    ),

  createInput: (
    overrides: Partial<CreateSeedLotInput> = {}
  ): CreateSeedLotInput => ({
    id: random.uuid(),
    userId: random.uuid(),
    plantId: random.uuid(),
    origin: 'purchased',
    supplier: 'Vivero del barrio',
    purchasedAt: '2026-02-14',
    ...overrides
  }),

  updateInput: (
    seedLot: SeedLot,
    overrides: Partial<UpdateSeedLotInput> = {}
  ): UpdateSeedLotInput => ({
    id: seedLot.id,
    userId: seedLot.userId,
    ...overrides
  })
};
