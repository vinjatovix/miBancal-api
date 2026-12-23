import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import {
  type GreenhouseAddress,
  type GreenhouseFinderDependencies,
  openGreenhouse
} from './findOwnedCanvas.js';

export type GetGreenhouseDependencies = GreenhouseFinderDependencies;

export class GetGreenhouse {
  private readonly dependencies: GetGreenhouseDependencies;

  constructor(dependencies: GetGreenhouseDependencies) {
    this.dependencies = dependencies;
  }

  async execute(address: GreenhouseAddress): Promise<Greenhouse> {
    const { greenhouse } = await openGreenhouse(this.dependencies, address);

    return greenhouse;
  }
}
