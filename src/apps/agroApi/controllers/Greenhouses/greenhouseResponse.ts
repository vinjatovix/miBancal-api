import type { Greenhouse } from '../../../../Contexts/Agro/Greenhouses/domain/entities/Greenhouse.js';
import type { GreenhouseResponse } from './responseSchemas.js';

export const toGreenhouseResponse = (
  greenhouse: Greenhouse
): GreenhouseResponse => ({
  id: greenhouse.id,
  locationId: greenhouse.locationId,
  name: greenhouse.name.value,
  width: greenhouse.width.value,
  height: greenhouse.height.value,
  shape: greenhouse.shape,
  position: greenhouse.position ?? null,
  rotation: greenhouse.rotation,
  createdAt: greenhouse.metadata.createdAt,
  updatedAt: greenhouse.metadata.updatedAt,
  version: greenhouse.version
});
