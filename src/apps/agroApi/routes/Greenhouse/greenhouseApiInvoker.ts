import { makeInvoker } from 'awilix-express';

import type { CreateGreenhouseController } from '../../controllers/Greenhouses/CreateGreenhouseController.js';
import type { DeleteGreenhouseController } from '../../controllers/Greenhouses/DeleteGreenhouseController.js';
import type { GetGreenhouseController } from '../../controllers/Greenhouses/GetGreenhouseController.js';
import type { ListGreenhousesController } from '../../controllers/Greenhouses/ListGreenhousesController.js';
import type { UpdateGreenhouseController } from '../../controllers/Greenhouses/UpdateGreenhouseController.js';

const api = ({
  createGreenhouseController,
  listGreenhousesController,
  getGreenhouseController,
  updateGreenhouseController,
  deleteGreenhouseController
}: {
  createGreenhouseController: CreateGreenhouseController;
  listGreenhousesController: ListGreenhousesController;
  getGreenhouseController: GetGreenhouseController;
  updateGreenhouseController: UpdateGreenhouseController;
  deleteGreenhouseController: DeleteGreenhouseController;
}) => ({
  createGreenhouse: createGreenhouseController.run,
  listGreenhouses: listGreenhousesController.run,
  getGreenhouse: getGreenhouseController.run,
  updateGreenhouse: updateGreenhouseController.run,
  deleteGreenhouse: deleteGreenhouseController.run
});

export const greenhouseApiInvoker = makeInvoker(api);
