import type {
  AnomalyAlertCounts,
  UnavailableAnomalyOutlook
} from '../../../../Anomalies/domain/outlook/index.js';
import type { LocationPermission } from '../../../../LocationSharing/domain/entities/LocationAccess.js';

export type AvailableAnomalyAlertLocation = AnomalyAlertCounts & {
  readonly locationId: string;
  readonly permission: LocationPermission;
  readonly status: 'available';
};

export type UnavailableAnomalyAlertLocation = {
  readonly locationId: string;
  readonly permission: LocationPermission;
  readonly status: 'unavailable';
  readonly reason: UnavailableAnomalyOutlook['reason'];
};

export type AnomalyAlertLocation =
  AvailableAnomalyAlertLocation | UnavailableAnomalyAlertLocation;

export type AnomalyAlertSummary = {
  readonly totals: AnomalyAlertCounts;
  readonly locations: readonly AnomalyAlertLocation[];
};
