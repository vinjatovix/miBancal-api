import { makeInvoker } from 'awilix-express';
import type { CopyBedController } from '../../controllers/Beds/CopyBedController.js';
import type { CreateBedController } from '../../controllers/Beds/CreateBedController.js';
import type { DeleteBedController } from '../../controllers/Beds/DeleteBedController.js';
import type { GetBedByIdController } from '../../controllers/Beds/GetBedByIdController.js';
import type { GetUserBedsController } from '../../controllers/Beds/GetUserBedsController.js';
import type { UpdateBedController } from '../../controllers/Beds/UpdateBedController.js';

const api = ({
  createBedController,
  copyBedController,
  getUserBedsController,
  getBedByIdController,
  updateBedController,
  deleteBedController
}: {
  createBedController: CreateBedController;
  copyBedController: CopyBedController;
  getUserBedsController: GetUserBedsController;
  getBedByIdController: GetBedByIdController;
  updateBedController: UpdateBedController;
  deleteBedController: DeleteBedController;
}) => ({
  createBed: createBedController.run,
  copyBed: copyBedController.run,
  listUserBeds: getUserBedsController.run,
  getBedById: getBedByIdController.run,
  updateBed: updateBedController.run,
  deleteBed: deleteBedController.run
});

export const bedApiInvoker = makeInvoker(api);
