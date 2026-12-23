import type { NextFunction } from 'express';

import { ExportPersonalDataController } from '../../../../../src/apps/agroApi/controllers/Users/ExportPersonalDataController.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import { ExportPersonalData } from '../../../../../src/Contexts/PersonalData/application/index.js';
import { BedRepositoryMock } from '../../../../Contexts/Agro/Beds/__mocks__/BedRepositoryMock.js';
import { UserBookmarksRepositoryMock } from '../../../../Contexts/Agro/Bookmarks/__mocks__/UserBookmarksRepositoryMock.js';
import { CultivationLogEntryRepositoryMock } from '../../../../Contexts/Agro/CultivationLogs/__mocks__/CultivationLogEntryRepositoryMock.js';
import { GreenhouseRepositoryMock } from '../../../../Contexts/Agro/Greenhouses/__mocks__/GreenhouseRepositoryMock.js';
import { LocationRepositoryMock } from '../../../../Contexts/Agro/Locations/__mocks__/LocationRepositoryMock.js';
import { InvitedEmailRepositoryMock } from '../../../../Contexts/Agro/LocationSharing/__mocks__/InvitedEmailRepositoryMock.js';
import { LocationAccessRepositoryMock } from '../../../../Contexts/Agro/LocationSharing/__mocks__/LocationAccessRepositoryMock.js';
import { PlantInstanceRepositoryMock } from '../../../../Contexts/Agro/PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantLikeRepositoryMock } from '../../../../Contexts/Agro/PlantLikes/__mocks__/PlantLikeRepositoryMock.js';
import { ReminderRepositoryMock } from '../../../../Contexts/Agro/Reminders/__mocks__/ReminderRepositoryMock.js';
import { SeedLotRepositoryMock } from '../../../../Contexts/Agro/SeedLots/__mocks__/SeedLotRepositoryMock.js';
import { AccountNameReaderFake } from '../../../../Contexts/Auth/__mocks__/AccountNameReaderFake.js';
import { AuthRepositoryMock } from '../../../../Contexts/Auth/__mocks__/AuthRepositoryMock.js';
import { PlantNameReaderMock } from '../../../../Contexts/PersonalData/__mocks__/PlantNameReaderMock.js';
import {
  buildNext,
  buildRequest,
  buildResponse
} from '../../shared/fixtures/httpFakes.js';

describe('ExportPersonalDataController', () => {
  const sessionUser: UserSessionInfo = {
    id: '11111111-1111-4111-8111-111111111111',
    username: 'gardener',
    email: 'gardener@example.com',
    roles: ['user']
  };

  let exportPersonalData: ExportPersonalData;
  let controller: ExportPersonalDataController;

  beforeEach(() => {
    exportPersonalData = new ExportPersonalData({
      authRepository: new AuthRepositoryMock(),
      locationRepository: new LocationRepositoryMock(),
      bedRepository: new BedRepositoryMock(),
      plantInstanceRepository: new PlantInstanceRepositoryMock(),
      greenhouseRepository: new GreenhouseRepositoryMock(),
      seedLotRepository: new SeedLotRepositoryMock(),
      reminderRepository: new ReminderRepositoryMock(),
      cultivationLogEntryRepository: new CultivationLogEntryRepositoryMock(),
      userBookmarksRepository: new UserBookmarksRepositoryMock(),
      plantLikeRepository: new PlantLikeRepositoryMock(),
      plantNameReader: new PlantNameReaderMock(),
      locationAccessRepository: new LocationAccessRepositoryMock(),
      invitedEmailRepository: new InvitedEmailRepositoryMock(),
      accountNameReader: new AccountNameReaderFake(),
      clock: () => new Date()
    });
    controller = new ExportPersonalDataController({ exportPersonalData });
  });

  it('forwards a failure of the use case to the error handler without starting the download', async () => {
    const failure = new TypeError('storage unavailable');
    jest.spyOn(exportPersonalData, 'execute').mockRejectedValue(failure);
    const { res, status, set } = buildResponse({ user: sessionUser });
    const next = buildNext();

    await controller.run(buildRequest(), res, next as NextFunction);

    expect(next).toHaveBeenCalledWith(failure);
    expect(set).not.toHaveBeenCalled();
    expect(status).not.toHaveBeenCalled();
  });
});
