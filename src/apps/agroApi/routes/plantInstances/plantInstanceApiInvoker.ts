import { makeInvoker } from 'awilix-express';
import type { GetPlantInstanceByIdController } from '../../controllers/PlantInstances/GetPlantInstanceByIdController.js';
import type { HandOverPlantInstancesController } from '../../controllers/PlantInstances/HandOverPlantInstancesController.js';
import type { ListCropHistoryController } from '../../controllers/PlantInstances/ListCropHistoryController.js';
import type { ListPlantInstancesController } from '../../controllers/PlantInstances/ListPlantInstancesController.js';
import type { PlacePlantInstanceBatchController } from '../../controllers/PlantInstances/PlacePlantInstanceBatchController.js';
import type { PlacePlantInstanceController } from '../../controllers/PlantInstances/PlacePlantInstanceController.js';
import type { RemovePlantInstanceBatchController } from '../../controllers/PlantInstances/RemovePlantInstanceBatchController.js';
import type { RemovePlantInstanceController } from '../../controllers/PlantInstances/RemovePlantInstanceController.js';
import type { TransplantPlantInstancesController } from '../../controllers/PlantInstances/TransplantPlantInstancesController.js';
import type { UpdatePlantInstanceBatchController } from '../../controllers/PlantInstances/UpdatePlantInstanceBatchController.js';
import type { UpdatePlantInstanceController } from '../../controllers/PlantInstances/UpdatePlantInstanceController.js';

const api = ({
  placePlantInstanceController,
  placePlantInstanceBatchController,
  getPlantInstanceByIdController,
  listPlantInstancesController,
  listCropHistoryController,
  updatePlantInstanceController,
  updatePlantInstanceBatchController,
  removePlantInstanceController,
  removePlantInstanceBatchController,
  transplantPlantInstancesController,
  handOverPlantInstancesController
}: {
  placePlantInstanceController: PlacePlantInstanceController;
  placePlantInstanceBatchController: PlacePlantInstanceBatchController;
  getPlantInstanceByIdController: GetPlantInstanceByIdController;
  listPlantInstancesController: ListPlantInstancesController;
  listCropHistoryController: ListCropHistoryController;
  updatePlantInstanceController: UpdatePlantInstanceController;
  updatePlantInstanceBatchController: UpdatePlantInstanceBatchController;
  removePlantInstanceController: RemovePlantInstanceController;
  removePlantInstanceBatchController: RemovePlantInstanceBatchController;
  transplantPlantInstancesController: TransplantPlantInstancesController;
  handOverPlantInstancesController: HandOverPlantInstancesController;
}) => ({
  placePlantInstance: placePlantInstanceController.run,
  placePlantInstanceBatch: placePlantInstanceBatchController.run,
  getPlantInstanceById: getPlantInstanceByIdController.run,
  listPlantInstances: listPlantInstancesController.run,
  listCropHistory: listCropHistoryController.run,
  updatePlantInstance: updatePlantInstanceController.run,
  updatePlantInstanceBatch: updatePlantInstanceBatchController.run,
  removePlantInstance: removePlantInstanceController.run,
  removePlantInstanceBatch: removePlantInstanceBatchController.run,
  transplantPlantInstances: transplantPlantInstancesController.run,
  handOverPlantInstances: handOverPlantInstancesController.run
});

export const plantInstanceApiInvoker = makeInvoker(api);
