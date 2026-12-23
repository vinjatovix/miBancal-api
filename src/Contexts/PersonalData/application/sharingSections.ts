import type { LocationRepository } from '../../Agro/Locations/domain/repositories/interfaces/LocationRepository.js';
import type { InvitedEmailRepository } from '../../Agro/LocationSharing/domain/repositories/interfaces/InvitedEmailRepository.js';
import type { LocationAccessRepository } from '../../Agro/LocationSharing/domain/repositories/interfaces/LocationAccessRepository.js';
import type { AccountNameReader } from '../../Auth/application/queries/AccountNameReader.js';
import { instant, sortedBy } from './exportOrder.js';
import type { SharingSections } from './types/index.js';

export type SharingSources = {
  readonly locationAccessRepository: LocationAccessRepository;
  readonly invitedEmailRepository: InvitedEmailRepository;
  readonly locationRepository: LocationRepository;
  readonly accountNameReader: AccountNameReader;
};

type NamesById = ReadonlyMap<string, string>;

type PlaceOfOwner = { readonly ownerId: string; readonly locationId: string };

/** Each location is read as its owner: these are never locations of the account. */
const locationNamesOf = async (
  places: readonly PlaceOfOwner[],
  locationRepository: LocationRepository
): Promise<NamesById> => {
  const ownerIds = [...new Set(places.map(({ ownerId }) => ownerId))];
  const locations = await Promise.all(
    ownerIds.map((owner) =>
      locationRepository.findOwnedByIds(
        places
          .filter(({ ownerId }) => ownerId === owner)
          .map(({ locationId }) => locationId),
        owner
      )
    )
  );

  return new Map(locations.flat().map(({ id, name }) => [id, name]));
};

/** Both sides of the shared locations of an account, at the instant `at`. */
export const readSharingSections = async (
  userId: string,
  at: Date,
  {
    locationAccessRepository,
    invitedEmailRepository,
    locationRepository,
    accountNameReader
  }: SharingSources
): Promise<SharingSections> => {
  const [held, granted, received, sent] = await Promise.all([
    locationAccessRepository.findAllByEditor(userId),
    locationAccessRepository.findAllByOwner(userId),
    invitedEmailRepository.findAllByAccount(userId, at),
    invitedEmailRepository.findAllByOwner(userId, at)
  ]);
  const placesOfOthers = [...held, ...received];
  const peopleIds = new Set([
    ...placesOfOthers.map(({ ownerId }) => ownerId),
    ...granted.map(({ editorId }) => editorId)
  ]);
  const [usernames, locationNames] = await Promise.all([
    accountNameReader.usernamesOf([...peopleIds]),
    locationNamesOf(placesOfOthers, locationRepository)
  ]);

  return {
    sharedLocations: sortedBy(
      held.flatMap(({ locationId, ownerId, permission, since }) => {
        const name = locationNames.get(locationId);
        const ownerUsername = usernames.get(ownerId);

        return name === undefined || ownerUsername === undefined
          ? []
          : [
              {
                locationId,
                name,
                ownerUsername,
                permission,
                since: instant(since)
              }
            ];
      }),
      ({ since, locationId }) => [since, locationId]
    ),
    receivedInvitations: sortedBy(
      received.flatMap(
        ({ invitation, locationId, ownerId, sentAt, expiresAt }) => {
          const locationName = locationNames.get(locationId);
          const invitedBy = usernames.get(ownerId);

          return invitation === undefined ||
            locationName === undefined ||
            invitedBy === undefined
            ? []
            : [
                {
                  id: invitation.id,
                  locationName,
                  invitedBy,
                  status: invitation.status,
                  sentAt: instant(sentAt),
                  expiresAt: instant(expiresAt)
                }
              ];
        }
      ),
      ({ sentAt, id }) => [sentAt, id]
    ),
    locationEditors: sortedBy(
      granted.flatMap(({ locationId, editorId, permission, since }) => {
        const username = usernames.get(editorId);

        return username === undefined
          ? []
          : [{ locationId, username, permission, since: instant(since) }];
      }),
      ({ since, username }) => [since, username]
    ),
    invitedEmails: sortedBy(
      sent.map(({ locationId, email, sentAt, expiresAt }) => ({
        locationId,
        email,
        sentAt: instant(sentAt),
        expiresAt: instant(expiresAt)
      })),
      ({ sentAt, email }) => [sentAt, email]
    )
  };
};
