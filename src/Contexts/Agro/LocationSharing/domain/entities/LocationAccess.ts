import type { UserId } from '../../../../Auth/domain/UserId.js';
import { AggregateRoot } from '../../../../shared/domain/entities/AggregateRoot.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { LocationId } from '../../../Locations/domain/LocationId.js';
import type { LocationAccessId } from '../LocationAccessId.js';

export type SharedPermission = Exclude<LocationPermission, 'owner'>;

export const LOCATION_PERMISSIONS = ['owner', 'editor'] as const;

export type LocationPermission = (typeof LOCATION_PERMISSIONS)[number];

/** Only for a record that the reader is already allowed to open. */
export const permissionOver = (
  ownerId: string,
  readerId: string
): LocationPermission => (ownerId === readerId ? 'owner' : 'editor');

export type LocationAccessProps = {
  readonly id: LocationAccessId;
  readonly locationId: LocationId;
  readonly ownerId: UserId;
  readonly editorId: UserId;
  readonly since: Date;
};

/** The permission of one account over one location of another person. */
export class LocationAccess extends AggregateRoot<LocationAccessId> {
  readonly permission: SharedPermission = 'editor';
  readonly locationId: LocationId;
  readonly ownerId: UserId;
  readonly editorId: UserId;
  readonly since: Date;

  constructor({
    id,
    locationId,
    ownerId,
    editorId,
    since
  }: LocationAccessProps) {
    super(id);
    if (editorId === ownerId) {
      throw new InvalidArgumentException(
        'The owner of a location cannot be its editor'
      );
    }

    this.locationId = locationId;
    this.ownerId = ownerId;
    this.editorId = editorId;
    this.since = since;
  }
}
