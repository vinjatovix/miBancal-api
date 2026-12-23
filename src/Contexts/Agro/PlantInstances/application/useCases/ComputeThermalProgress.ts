import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { PlantRepository } from '../../../Plants/domain/repositories/interfaces/PlantRepository.js';
import type { PlantThermal } from '../../../Plants/domain/value-objects/PlantThermal.js';
import type { SiteWeatherReader } from '../../../shared/application/weather/index.js';
import {
  mergeSiteWeatherNeeds,
  type SiteWeather
} from '../../../shared/domain/siteWeather/index.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import {
  assessCropThermalProgress,
  siteWeatherNeedsOf,
  type CropPlaces,
  type CropThermalProgress,
  type ThermalCropContext
} from '../../domain/thermal/index.js';

type CropContext = ThermalCropContext & { readonly crop: PlantInstance };

export type ComputeThermalProgressDependencies = {
  plantRepository: PlantRepository;
  bedRepository: BedRepository;
  locationRepository: LocationRepository;
  siteWeatherReader: SiteWeatherReader;
};

const distinct = (values: readonly string[]): string[] => [...new Set(values)];

const bedIdsOf = (crops: readonly PlantInstance[]): string[] =>
  distinct(
    crops.flatMap((crop) => [
      crop.bedId,
      ...crop.residences().map(({ bedId }) => bedId)
    ])
  );

const locationIdsOf = (
  crops: readonly PlantInstance[],
  beds: readonly Bed[]
): string[] =>
  distinct([
    ...crops.flatMap((crop) =>
      crop.residences().flatMap(({ locationId }) => locationId ?? [])
    ),
    ...beds.flatMap(({ locationId }) => locationId ?? [])
  ]);

export class ComputeThermalProgress {
  private readonly plantRepository: PlantRepository;
  private readonly bedRepository: BedRepository;
  private readonly locationRepository: LocationRepository;
  private readonly siteWeatherReader: SiteWeatherReader;

  constructor({
    plantRepository,
    bedRepository,
    locationRepository,
    siteWeatherReader
  }: ComputeThermalProgressDependencies) {
    this.plantRepository = plantRepository;
    this.bedRepository = bedRepository;
    this.locationRepository = locationRepository;
    this.siteWeatherReader = siteWeatherReader;
  }

  async execute(
    crops: readonly PlantInstance[]
  ): Promise<ReadonlyMap<string, CropThermalProgress>> {
    if (crops.length === 0) return new Map();

    const [thermalByPlant, places] = await Promise.all([
      this.thermalProfiles(crops),
      this.places(crops)
    ]);
    const contexts: CropContext[] = crops.map((crop) => ({
      crop,
      thermal: thermalByPlant.get(crop.plantId),
      places
    }));
    const weatherBySite = await this.weatherFor(contexts);

    return new Map(
      contexts.map((context) => [
        context.crop.id,
        assessCropThermalProgress({ ...context, weatherBySite })
      ])
    );
  }

  private async thermalProfiles(
    crops: readonly PlantInstance[]
  ): Promise<ReadonlyMap<string, PlantThermal>> {
    const plants = await this.plantRepository.findByIds(
      distinct(crops.map(({ plantId }) => plantId))
    );

    return new Map(
      plants.flatMap((plant) => {
        const { thermal } = plant.phenology;
        return thermal === undefined ? [] : [[plant.id, thermal] as const];
      })
    );
  }

  /** Places are read with the owner of each crop, whoever asks for them. */
  private async places(crops: readonly PlantInstance[]): Promise<CropPlaces> {
    const places = await Promise.all(
      distinct(crops.map(({ userId }) => userId)).map((ownerId) =>
        this.placesOf(
          crops.filter(({ userId }) => userId === ownerId),
          ownerId
        )
      )
    );

    return {
      bedsById: new Map(places.flatMap(({ bedsById }) => [...bedsById])),
      sitesById: new Map(places.flatMap(({ sitesById }) => [...sitesById]))
    };
  }

  private async placesOf(
    crops: readonly PlantInstance[],
    ownerId: string
  ): Promise<CropPlaces> {
    const beds = await this.bedRepository.findOwnedByIds(
      bedIdsOf(crops),
      ownerId
    );
    const locations = await this.locationRepository.findOwnedByIds(
      locationIdsOf(crops, beds),
      ownerId
    );

    return {
      bedsById: new Map<string, Bed>(beds.map((bed) => [bed.id, bed])),
      sitesById: new Map<string, Location>(
        locations.map((location) => [location.id, location])
      )
    };
  }

  private async weatherFor(
    contexts: readonly ThermalCropContext[]
  ): Promise<ReadonlyMap<string, SiteWeather>> {
    const needs = mergeSiteWeatherNeeds(contexts.flatMap(siteWeatherNeedsOf));

    return needs.length === 0 ? new Map() : this.siteWeatherReader.read(needs);
  }
}
