import {
  readLocationLayout,
  type ReadLocationLayoutDependencies
} from './readLocationLayout.js';
import type { LocationLayoutResult } from './types/LocationLayoutDto.js';

export type GetLocationLayoutDependencies = ReadLocationLayoutDependencies;

export class GetLocationLayout {
  private readonly dependencies: ReadLocationLayoutDependencies;

  constructor(dependencies: GetLocationLayoutDependencies) {
    this.dependencies = dependencies;
  }

  execute(locationId: string, userId: string): Promise<LocationLayoutResult> {
    return readLocationLayout(this.dependencies, locationId, userId);
  }
}
