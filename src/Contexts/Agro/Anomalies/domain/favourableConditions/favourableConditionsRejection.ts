import { scopedRejection } from '../../../shared/domain/citations/index.js';

export { PAST_DAYS_SHOWN as CONSECUTIVE_DAYS_MAX } from './outlookDays.js';

export const TEMPERATURE_RANGE = { min: -5, max: 50 } as const;
export const HUMIDITY_RANGE = { min: 0, max: 100 } as const;
export const WET_LEAVES_MAX_HOURS = 24;

export const { reject: rejectFavourableField, text: favourableConditionsText } =
  scopedRejection('favourableConditions');
