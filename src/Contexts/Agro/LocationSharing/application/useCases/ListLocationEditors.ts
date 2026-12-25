import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { AccountNameReader } from '../../../../Auth/application/queries/AccountNameReader.js';
import type { LocationAccessRepository } from '../../domain/repositories/interfaces/LocationAccessRepository.js';
import { ensureOwner } from '../services/accessGuards.js';
import type { GardenAccess } from '../services/GardenAccess.js';
import type { LocationEditor } from './types/LocationEditor.js';

export type ListLocationEditorsDependencies = {
  gardenAccess: GardenAccess;
  locationAccessRepository: LocationAccessRepository;
  accountNameReader: AccountNameReader;
};

export class ListLocationEditors {
  private readonly gardenAccess: GardenAccess;
  private readonly accesses: LocationAccessRepository;
  private readonly accountNameReader: AccountNameReader;

  constructor({
    gardenAccess,
    locationAccessRepository,
    accountNameReader
  }: ListLocationEditorsDependencies) {
    this.gardenAccess = gardenAccess;
    this.accesses = locationAccessRepository;
    this.accountNameReader = accountNameReader;
  }

  async execute(
    locationId: string,
    userId: string,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<LocationEditor>> {
    ensureOwner(await this.gardenAccess.openLocation(locationId, userId));

    const page = await this.accesses.listByLocation(locationId, pagination);
    const usernames = await this.accountNameReader.usernamesOf(
      page.data.map(({ editorId }) => editorId)
    );

    return {
      ...page,
      data: page.data.flatMap(({ id, editorId, since }) => {
        const username = usernames.get(editorId);
        return username === undefined ? [] : [{ id, username, since }];
      })
    };
  }
}
