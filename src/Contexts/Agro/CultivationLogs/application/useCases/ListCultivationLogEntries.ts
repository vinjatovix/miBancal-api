import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import {
  type LocationPermission,
  permissionOver
} from '../../../LocationSharing/domain/entities/LocationAccess.js';
import {
  type CultivationLogDirection,
  type CultivationLogEntryView,
  type CultivationLogPageQuery,
  type CultivationLogPosition,
  DEFAULT_LOG_DIRECTION
} from '../../domain/entities/types/index.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';

export type ListCultivationLogEntriesDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  gardenAccess: GardenAccess;
};

export type ListCultivationLogEntriesInput = Omit<
  CultivationLogPageQuery,
  'direction'
> & {
  direction?: CultivationLogDirection;
  /** Both kinds when absent. */
  permissions?: readonly LocationPermission[];
};

export type ListedCultivationLogEntry = CultivationLogEntryView & {
  permission: LocationPermission;
};

export type ListedCultivationLog = {
  views: ListedCultivationLogEntry[];
  /** Position of the last entry; present only when more entries follow. */
  next?: CultivationLogPosition;
  direction: CultivationLogDirection;
};

export class ListCultivationLogEntries {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly gardenAccess: GardenAccess;

  constructor({
    cultivationLogEntryRepository,
    gardenAccess
  }: ListCultivationLogEntriesDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.gardenAccess = gardenAccess;
  }

  async execute(
    userId: string,
    {
      direction = DEFAULT_LOG_DIRECTION,
      permissions,
      ...options
    }: ListCultivationLogEntriesInput
  ): Promise<ListedCultivationLog> {
    const reach = await this.gardenAccess.reachOf(userId, permissions);
    const { entries, next } =
      await this.cultivationLogEntryRepository.findPageSeenFrom(reach, {
        ...options,
        direction
      });

    return {
      views: entries.flatMap((entry) => {
        const view = entry.seenFrom(reach);

        return view === null
          ? []
          : [{ ...view, permission: permissionOver(entry.userId, userId) }];
      }),
      ...(next && { next }),
      direction
    };
  }
}
