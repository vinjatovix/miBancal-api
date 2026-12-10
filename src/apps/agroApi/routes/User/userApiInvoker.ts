import { makeInvoker } from 'awilix-express';

import type { ChangeUserRolesController } from '../../controllers/Users/ChangeUserRolesController.js';
import type { ExportPersonalDataController } from '../../controllers/Users/ExportPersonalDataController.js';
import type { GetUserProfileController } from '../../controllers/Users/GetUserProfileController.js';
import type { LookupUserController } from '../../controllers/Users/LookupUserController.js';
import type { UpdateUserProfileController } from '../../controllers/Users/UpdateUserProfileController.js';

const api = ({
  changeUserRolesController,
  exportPersonalDataController,
  getUserProfileController,
  lookupUserController,
  updateUserProfileController
}: {
  changeUserRolesController: ChangeUserRolesController;
  exportPersonalDataController: ExportPersonalDataController;
  getUserProfileController: GetUserProfileController;
  lookupUserController: LookupUserController;
  updateUserProfileController: UpdateUserProfileController;
}) => ({
  changeUserRoles: changeUserRolesController.run,
  exportPersonalData: exportPersonalDataController.run,
  getUserProfile: getUserProfileController.run,
  lookupUser: lookupUserController.run,
  updateUserProfile: updateUserProfileController.run
});

export const userApiInvoker = makeInvoker(api);
