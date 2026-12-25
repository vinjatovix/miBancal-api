import { randomLocationId } from '../../../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import {
  LocationAccess,
  type LocationAccessProps
} from '../../../../../../src/Contexts/Agro/LocationSharing/domain/entities/LocationAccess.js';
import { randomLocationAccessId } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/LocationAccessId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';

export const LocationAccessMother = {
  create: (overrides: Partial<LocationAccessProps> = {}): LocationAccess =>
    new LocationAccess({
      id: randomLocationAccessId(),
      locationId: randomLocationId(),
      ownerId: randomUserId(),
      editorId: randomUserId(),
      since: new Date('2026-12-23T10:05:00.000Z'),
      ...overrides
    })
};
