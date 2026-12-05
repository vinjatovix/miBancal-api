import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedProps } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedProps.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { CropPlaces } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/index.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';

export const CropPlacesMother = {
  site(latitude = 40.4168, longitude = -3.7038): Location {
    return LocationFactory.domainBase({ latitude, longitude });
  },

  siteWithoutCoordinates(): Location {
    return LocationFactory.withoutCoordinates();
  },

  bed(site: Location | undefined, overrides: Partial<BedProps> = {}): Bed {
    return BedFactory.create({
      locationId: site === undefined ? null : site.id,
      ...overrides
    });
  },

  gardenBed(
    site: Location | undefined,
    overrides: Partial<BedProps> = {}
  ): Bed {
    return CropPlacesMother.bed(site, {
      environment: 'outdoor',
      bedType: 'in_ground',
      ...overrides
    });
  },

  seedbed(site: Location | undefined, overrides: Partial<BedProps> = {}): Bed {
    return CropPlacesMother.bed(site, { bedType: 'seedbed', ...overrides });
  },

  places(beds: readonly Bed[], sites: readonly Location[] = []): CropPlaces {
    return {
      bedsById: new Map<string, Bed>(beds.map((bed) => [bed.id, bed])),
      sitesById: new Map<string, Location>(sites.map((site) => [site.id, site]))
    };
  }
};
