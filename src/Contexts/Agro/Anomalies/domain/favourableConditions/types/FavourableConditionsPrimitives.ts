export type FavourableTemperatureRange = { min: number; max: number };

export type FavourableHumidityRange = { min?: number; max?: number };

export type FavourableWetLeaves = { minHours: number };

export type FavourableConditionsPrimitives = {
  temperature: FavourableTemperatureRange;
  humidity?: FavourableHumidityRange;
  wetLeaves?: FavourableWetLeaves;
  consecutiveDays: number;
  approximate?: boolean;
  sources?: string[];
};
