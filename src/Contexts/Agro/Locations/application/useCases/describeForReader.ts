import type { AccountNameReader } from '../../../../Auth/application/queries/AccountNameReader.js';
import type { Opened } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Location } from '../../domain/entities/Location.js';
import type { LocationForReader } from './types/LocationForReader.js';

/** Reads the owner's name only when the reader is not the owner. */
export const describeForReader = async (
  accountNameReader: AccountNameReader,
  { record: location, ownerId, permission }: Opened<Location>
): Promise<LocationForReader> => {
  if (permission === 'owner') return { location, permission };

  const usernames = await accountNameReader.usernamesOf([ownerId]);
  const ownerUsername = usernames.get(ownerId);

  return {
    location,
    permission,
    ...(ownerUsername !== undefined && { ownerUsername })
  };
};
