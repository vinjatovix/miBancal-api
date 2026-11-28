import type {
  FavourableHumidityRange,
  FavourableTemperatureRange,
  FavourableWetLeaves
} from './FavourableConditionsPrimitives.js';

export type FavourableConditionsChanges = {
  temperature?: FavourableTemperatureRange;
  humidity?: FavourableHumidityRange | null;
  wetLeaves?: FavourableWetLeaves | null;
  consecutiveDays?: number;
  approximate?: boolean | null;
  sources?: string[] | null;
};
