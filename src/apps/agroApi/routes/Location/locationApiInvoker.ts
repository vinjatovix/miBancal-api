import { makeInvoker } from 'awilix-express';

import type { CreateLocationController } from '../../controllers/Locations/CreateLocationController.js';
import type { DeleteLocationController } from '../../controllers/Locations/DeleteLocationController.js';
import type { GetLocationAnomalyOutlookController } from '../../controllers/Locations/GetLocationAnomalyOutlookController.js';
import type { GetLocationByIdController } from '../../controllers/Locations/GetLocationByIdController.js';
import type { GetUserLocationsController } from '../../controllers/Locations/GetUserLocationsController.js';
import type { LocationLayoutGetController } from '../../controllers/Locations/LocationLayoutGetController.js';
import type { LocationLayoutPatchController } from '../../controllers/Locations/LocationLayoutPatchController.js';
import type { UpdateLocationController } from '../../controllers/Locations/UpdateLocationController.js';

const api = ({
  createLocationController,
  getUserLocationsController,
  getLocationByIdController,
  updateLocationController,
  deleteLocationController,
  locationLayoutPatchController,
  locationLayoutGetController,
  getLocationAnomalyOutlookController
}: {
  createLocationController: CreateLocationController;
  getUserLocationsController: GetUserLocationsController;
  getLocationByIdController: GetLocationByIdController;
  updateLocationController: UpdateLocationController;
  deleteLocationController: DeleteLocationController;
  locationLayoutPatchController: LocationLayoutPatchController;
  locationLayoutGetController: LocationLayoutGetController;
  getLocationAnomalyOutlookController: GetLocationAnomalyOutlookController;
}) => ({
  createLocation: createLocationController.run,
  listUserLocations: getUserLocationsController.run,
  getLocationById: getLocationByIdController.run,
  updateLocation: updateLocationController.run,
  deleteLocation: deleteLocationController.run,
  updateLocationLayout: locationLayoutPatchController.run,
  getLocationLayout: locationLayoutGetController.run,
  getLocationAnomalyOutlook: getLocationAnomalyOutlookController.run
});

export const locationApiInvoker = makeInvoker(api);
