import type {
  CalendarDate,
  Coordinates
} from '../../../../../../shared/domain/value-objects/index.js';
import type { CropSite } from './CropSite.js';

export type CropTransplant = {
  from: CropSite;
  to: CropSite;
  position?: Coordinates | undefined;
  on: CalendarDate;
};
