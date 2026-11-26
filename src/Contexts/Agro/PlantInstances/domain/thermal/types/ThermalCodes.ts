export const UnavailableReason = {
  harvested: 'harvested',
  noThermalProfile: 'noThermalProfile',
  indoor: 'indoor',
  noSiteCoordinates: 'noSiteCoordinates'
} as const;

export type UnavailableReason =
  (typeof UnavailableReason)[keyof typeof UnavailableReason];

export const ThermalWarning = {
  greenhouse: 'greenhouse',
  nursery: 'nursery'
} as const;

export type ThermalWarning =
  (typeof ThermalWarning)[keyof typeof ThermalWarning];

export const ProjectionUnavailableReason = {
  typicalTemperaturesUnavailable: 'typicalTemperaturesUnavailable',
  notReachedWithinYear: 'notReachedWithinYear'
} as const;

export type ProjectionUnavailableReason =
  (typeof ProjectionUnavailableReason)[keyof typeof ProjectionUnavailableReason];
