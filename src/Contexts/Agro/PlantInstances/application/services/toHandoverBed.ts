import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { HandoverBed } from '../interfaces/HandoverLog.js';

export const toHandoverBed = (bed: Bed): HandoverBed => ({
  id: bed.id,
  name: bed.name.value,
  locationId: bed.locationId
});
