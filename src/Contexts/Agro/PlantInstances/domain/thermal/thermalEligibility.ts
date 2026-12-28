import type { PlantThermal } from '../../../Plants/domain/value-objects/PlantThermal.js';
import { coordinatesOf } from '../../../shared/domain/siteWeather/index.js';
import type { PlantInstance } from '../entities/PlantInstance.js';
import { CropGrowthStatus } from '../entities/types/index.js';
import { siteIdOfBed, type CropPlaces } from './CropPlaces.js';
import { UnavailableReason } from './types/index.js';

export type ThermalCrop = Pick<
  PlantInstance,
  | 'bedId'
  | 'growthStatus'
  | 'sownAt'
  | 'boughtSeedling'
  | 'arrival'
  | 'isSowingDayEstimated'
  | 'residences'
>;

export type ThermalCropContext = {
  readonly crop: ThermalCrop;
  readonly thermal: PlantThermal | undefined;
  readonly places: CropPlaces;
};

export type ThermalEligibility =
  | { readonly eligible: false; readonly reason: UnavailableReason }
  | {
      readonly eligible: true;
      readonly thermal: PlantThermal;
      readonly siteId: string;
    };

const ineligible = (reason: UnavailableReason): ThermalEligibility => ({
  eligible: false,
  reason
});

const locatedSiteIdOf = ({
  crop,
  places
}: ThermalCropContext): string | undefined => {
  const siteId = siteIdOfBed(places.bedsById.get(crop.bedId));
  const located =
    siteId !== undefined &&
    coordinatesOf(places.sitesById.get(siteId)) !== undefined;

  return located ? siteId : undefined;
};

export const thermalEligibilityOf = (
  context: ThermalCropContext
): ThermalEligibility => {
  const { crop, thermal, places } = context;

  if (crop.growthStatus === CropGrowthStatus.HARVESTED) {
    return ineligible(UnavailableReason.harvested);
  }
  if (crop.growthStatus === CropGrowthStatus.DEAD) {
    return ineligible(UnavailableReason.dead);
  }
  if (thermal === undefined) {
    return ineligible(UnavailableReason.noThermalProfile);
  }
  if (places.bedsById.get(crop.bedId)?.environment === 'indoor') {
    return ineligible(UnavailableReason.indoor);
  }

  const siteId = locatedSiteIdOf(context);

  return siteId === undefined
    ? ineligible(UnavailableReason.noSiteCoordinates)
    : { eligible: true, thermal, siteId };
};
