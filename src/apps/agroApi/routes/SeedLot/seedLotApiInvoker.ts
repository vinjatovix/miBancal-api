import { makeInvoker } from 'awilix-express';

import type { CreateSeedLotController } from '../../controllers/SeedLots/CreateSeedLotController.js';
import type { DeleteSeedLotController } from '../../controllers/SeedLots/DeleteSeedLotController.js';
import type { GetSeedLotByIdController } from '../../controllers/SeedLots/GetSeedLotByIdController.js';
import type { GetSeedLotGerminationRatioController } from '../../controllers/SeedLots/GetSeedLotGerminationRatioController.js';
import type { ListSeedLotsController } from '../../controllers/SeedLots/ListSeedLotsController.js';
import type { UpdateSeedLotController } from '../../controllers/SeedLots/UpdateSeedLotController.js';

const api = ({
  createSeedLotController,
  listSeedLotsController,
  getSeedLotByIdController,
  updateSeedLotController,
  deleteSeedLotController,
  getSeedLotGerminationRatioController
}: {
  createSeedLotController: CreateSeedLotController;
  listSeedLotsController: ListSeedLotsController;
  getSeedLotByIdController: GetSeedLotByIdController;
  updateSeedLotController: UpdateSeedLotController;
  deleteSeedLotController: DeleteSeedLotController;
  getSeedLotGerminationRatioController: GetSeedLotGerminationRatioController;
}) => ({
  createSeedLot: createSeedLotController.run,
  listSeedLots: listSeedLotsController.run,
  getSeedLotById: getSeedLotByIdController.run,
  updateSeedLot: updateSeedLotController.run,
  deleteSeedLot: deleteSeedLotController.run,
  getSeedLotGerminationRatio: getSeedLotGerminationRatioController.run
});

export const seedLotApiInvoker = makeInvoker(api);
