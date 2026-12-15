import { ERA5_FINALIZATION_LAG_DAYS } from '../../History/domain/ArchiveHorizon.js';

// Stored history ends at the latest finalized day, the worker may be one day
// behind it, and the site's day may be one day ahead of the UTC day.
export const FORECAST_RECENT_PAST_DAYS = ERA5_FINALIZATION_LAG_DAYS + 2;
