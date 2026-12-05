import { patchField } from '../../../../../shared/domain/utils/patchField.js';
import { normaliseCitations } from '../../../shared/domain/citations/index.js';
import {
  CONSECUTIVE_DAYS_MAX,
  favourableConditionsText,
  HUMIDITY_RANGE,
  rejectFavourableField,
  TEMPERATURE_RANGE,
  WET_LEAVES_MAX_HOURS
} from './favourableConditionsRejection.js';
import type {
  FavourableConditionsChanges,
  FavourableConditionsPrimitives,
  FavourableHumidityRange,
  FavourableTemperatureRange,
  FavourableWetLeaves
} from './types/index.js';

type Bounds = { readonly min: number; readonly max: number };

type ConditionsDraft = {
  readonly temperature: FavourableTemperatureRange;
  readonly humidity?: FavourableHumidityRange | undefined;
  readonly wetLeaves?: FavourableWetLeaves | undefined;
  readonly consecutiveDays: number;
  readonly approximate?: boolean | undefined;
  readonly sources?: readonly string[] | undefined;
};

const requiredForNewConditions = (field: string): never =>
  rejectFavourableField(field, 'is required for new conditions');

const isWithin = (value: number, { min, max }: Bounds): boolean =>
  Number.isFinite(value) && value >= min && value <= max;

const isPositiveUpTo = (value: number, max: number): boolean =>
  value > 0 && value <= max;

const checkBound = (
  value: number,
  bounds: Bounds,
  field: string,
  unit: string
): void => {
  if (!isWithin(value, bounds)) {
    rejectFavourableField(
      field,
      `must be between ${bounds.min} and ${bounds.max} ${unit}`
    );
  }
};

const checkBelow = (min: number, max: number, field: string): void => {
  if (min >= max)
    rejectFavourableField(field, 'must be greater than the minimum');
};

const temperatureRangeOf = ({
  min,
  max
}: FavourableTemperatureRange): FavourableTemperatureRange => {
  checkBound(min, TEMPERATURE_RANGE, 'temperature.min', '°C');
  checkBound(max, TEMPERATURE_RANGE, 'temperature.max', '°C');
  checkBelow(min, max, 'temperature.max');
  return { min, max };
};

const humidityRangeOf = (
  range: FavourableHumidityRange
): FavourableHumidityRange => {
  const { min, max } = range;
  if (min === undefined && max === undefined) {
    rejectFavourableField('humidity', 'needs a minimum or a maximum');
  }
  if (min !== undefined) checkBound(min, HUMIDITY_RANGE, 'humidity.min', '%');
  if (max !== undefined) checkBound(max, HUMIDITY_RANGE, 'humidity.max', '%');
  if (min !== undefined && max !== undefined) {
    checkBelow(min, max, 'humidity.max');
  }
  return { ...range };
};

const wetLeavesOf = ({
  minHours
}: FavourableWetLeaves): FavourableWetLeaves => {
  if (!isPositiveUpTo(minHours, WET_LEAVES_MAX_HOURS)) {
    rejectFavourableField(
      'wetLeaves.minHours',
      `must be above 0 and at most ${WET_LEAVES_MAX_HOURS} hours`
    );
  }
  return { minHours };
};

const consecutiveDaysOf = (value: number): number => {
  if (!Number.isInteger(value) || value < 1 || value > CONSECUTIVE_DAYS_MAX) {
    rejectFavourableField(
      'consecutiveDays',
      `must be a whole number from 1 to ${CONSECUTIVE_DAYS_MAX}`
    );
  }
  return value;
};

const sourcesOf = (sources: readonly string[]): string[] | undefined => {
  const normalised = normaliseCitations(
    sources,
    favourableConditionsText,
    rejectFavourableField
  );
  return normalised.length > 0 ? normalised : undefined;
};

export class FavourableConditions {
  private readonly temperature: FavourableTemperatureRange;
  private readonly humidity?: FavourableHumidityRange;
  private readonly wetLeaves?: FavourableWetLeaves;
  private readonly consecutiveDays: number;
  private readonly approximate: boolean;
  private readonly sources?: string[];

  private constructor(draft: ConditionsDraft) {
    this.temperature = temperatureRangeOf(draft.temperature);
    if (draft.humidity !== undefined) {
      this.humidity = humidityRangeOf(draft.humidity);
    }
    if (draft.wetLeaves !== undefined) {
      this.wetLeaves = wetLeavesOf(draft.wetLeaves);
    }
    this.consecutiveDays = consecutiveDaysOf(draft.consecutiveDays);
    this.approximate = draft.approximate === true;
    const sources = sourcesOf(draft.sources ?? []);
    if (sources !== undefined) this.sources = sources;
  }

  static fromChanges(
    changes: FavourableConditionsChanges
  ): FavourableConditions {
    const temperature =
      changes.temperature ?? requiredForNewConditions('temperature');
    const consecutiveDays =
      changes.consecutiveDays ?? requiredForNewConditions('consecutiveDays');
    return new FavourableConditions({
      temperature,
      humidity: changes.humidity ?? undefined,
      wetLeaves: changes.wetLeaves ?? undefined,
      consecutiveDays,
      approximate: changes.approximate ?? undefined,
      sources: changes.sources ?? undefined
    });
  }

  static fromPrimitives(
    primitives: FavourableConditionsPrimitives
  ): FavourableConditions {
    return new FavourableConditions(primitives);
  }

  update(changes: FavourableConditionsChanges): FavourableConditions {
    return new FavourableConditions({
      temperature: changes.temperature ?? this.temperature,
      humidity: patchField(changes.humidity, this.humidity),
      wetLeaves: patchField(changes.wetLeaves, this.wetLeaves),
      consecutiveDays: changes.consecutiveDays ?? this.consecutiveDays,
      approximate: patchField(changes.approximate, this.approximate),
      sources: patchField(changes.sources, this.sources)
    });
  }

  toPrimitives(): FavourableConditionsPrimitives {
    return {
      temperature: { ...this.temperature },
      ...(this.humidity !== undefined && { humidity: { ...this.humidity } }),
      ...(this.wetLeaves !== undefined && {
        wetLeaves: { ...this.wetLeaves }
      }),
      consecutiveDays: this.consecutiveDays,
      ...(this.approximate && { approximate: true as const }),
      ...(this.sources !== undefined && { sources: [...this.sources] })
    };
  }
}
