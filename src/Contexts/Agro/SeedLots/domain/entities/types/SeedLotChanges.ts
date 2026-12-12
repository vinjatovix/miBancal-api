import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { SeedLotOrigin } from './SeedLotOrigin.js';

/** PATCH semantics: `undefined` keeps a field, `null` clears it. */
export type SeedLotChanges = {
  variety?: string | null | undefined;
  origin?: SeedLotOrigin | undefined;
  supplier?: string | null | undefined;
  purchasedAt?: CalendarDate | null | undefined;
  harvestedAt?: CalendarDate | null | undefined;
  expiresAt?: CalendarDate | null | undefined;
  season?: string | null | undefined;
  notes?: string | null | undefined;
};
