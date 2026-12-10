import { makeInvoker } from 'awilix-express';

import type { ChangeUserRolesController } from '../../controllers/Users/ChangeUserRolesController.js';
import type { ExportPersonalDataController } from '../../controllers/Users/ExportPersonalDataController.js';
import type { GetUserProfileController } from '../../controllers/Users/GetUserProfileController.js';
import type { LookupUserController } from '../../controllers/Users/LookupUserController.js';
import type { RequestAccountDeletionController } from '../../controllers/Users/RequestAccountDeletionController.js';
import type { UpdateUserProfileController } from '../../controllers/Users/UpdateUserProfileController.js';

const api = ({
  changeUserRolesController,
  exportPersonalDataController,
  getUserProfileController,
  lookupUserController,
  requestAccountDeletionController,
  updateUserProfileController
}: {
  changeUserRolesController: ChangeUserRolesController;
  exportPersonalDataController: ExportPersonalDataController;
  getUserProfileController: GetUserProfileController;
  lookupUserController: LookupUserController;
  requestAccountDeletionController: RequestAccountDeletionController;
  updateUserProfileController: UpdateUserProfileController;
}) => ({
  changeUserRoles: changeUserRolesController.run,
  exportPersonalData: exportPersonalDataController.run,
  getUserProfile: getUserProfileController.run,
  lookupUser: lookupUserController.run,
  requestAccountDeletion: requestAccountDeletionController.run,
  updateUserProfile: updateUserProfileController.run
});

export const userApiInvoker = makeInvoker(api);
