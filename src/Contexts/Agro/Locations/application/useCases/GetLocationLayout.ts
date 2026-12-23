import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import {
  readLayoutOf,
  type ReadLayoutContentDependencies
} from './readLocationLayout.js';
import type { LocationLayoutResult } from './types/LocationLayoutDto.js';

export type GetLocationLayoutDependencies = ReadLayoutContentDependencies & {
  gardenAccess: GardenAccess;
};

export class GetLocationLayout {
  private readonly dependencies: GetLocationLayoutDependencies;

  constructor(dependencies: GetLocationLayoutDependencies) {
    this.dependencies = dependencies;
  }

  async execute(
    locationId: string,
    userId: string
  ): Promise<LocationLayoutResult> {
    const { record: location } =
      await this.dependencies.gardenAccess.openLocation(locationId, userId);

    return readLayoutOf(this.dependencies, location);
  }
}
