export const UnavailableReason = {
  harvested: 'harvested',
  dead: 'dead',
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
