import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { UserId } from '../../../../../Auth/domain/UserId.js';
import type { Metadata } from '../../../../../shared/domain/valueObject/Metadata.js';
import type { PlantId } from '../../../../Plants/domain/PlantId.js';
import type { SeedLotId } from '../../SeedLotId.js';
import type { SeedLotOrigin } from './SeedLotOrigin.js';
import type { SeedLotStatus } from './SeedLotStatus.js';

export type SeedLotProps = {
  id: SeedLotId;
  userId: UserId;
  plantId: PlantId;
  variety?: string | undefined;
  origin: SeedLotOrigin;
  supplier?: string | undefined;
  purchasedAt?: CalendarDate | undefined;
  harvestedAt?: CalendarDate | undefined;
  expiresAt?: CalendarDate | undefined;
  season?: string | undefined;
  notes?: string | undefined;
  status?: SeedLotStatus;
  deletedAt?: Date | undefined;
  metadata: Metadata;
  version?: number;
};
