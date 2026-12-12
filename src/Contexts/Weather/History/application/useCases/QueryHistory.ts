import {
  Coordinates,
  type CoordinatesPrimitives,
  GeographicCell
} from '../../../../shared/domain/spatial/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import {
  CoordinatesRequiredError,
  DateRange,
  EMPTY_WEATHER_VARIABLE_SELECTION,
  InvalidDateRangeError,
  moonCalendar,
  type LunarEphemeris,
  type MoonCalendar,
  type WeatherVariableSelection
} from '../../../shared/domain/index.js';
import type {
  DailyWeatherRecord,
  WeatherHistoryRepository
} from '../../domain/index.js';
import type { RegisterRequestedCell } from './RegisterRequestedCell.js';

export type QueryHistoryInput = {
  latitude?: number | undefined;
  longitude?: number | undefined;
  from?: string | undefined;
  to?: string | undefined;
  variables?: WeatherVariableSelection | undefined;
};

export type UncoveredRange = { from: string; to: string };

export type QueryHistoryResult = {
  cell: string;
  coordinates: CoordinatesPrimitives;
  range: { from: string; to: string };
  records: DailyWeatherRecord[];
  uncovered: UncoveredRange[];
  variables: WeatherVariableSelection;
  moonByDate: MoonCalendar;
};

export type QueryHistoryDependencies = {
  weatherHistoryRepository: WeatherHistoryRepository;
  registerRequestedCell: RegisterRequestedCell;
  weatherHistoryMaxRangeDays: number;
  weatherGeohashPrecision: number;
  lunarEphemeris: LunarEphemeris;
  logger: AppLogger;
};

const computeUncovered = (
  allDays: string[],
  covered: ReadonlySet<string>
): UncoveredRange[] => {
  const uncovered: UncoveredRange[] = [];
  let start: string | undefined;
  let previous: string | undefined;

  for (const day of allDays) {
    if (covered.has(day)) {
      if (start !== undefined && previous !== undefined) {
        uncovered.push({ from: start, to: previous });
        start = undefined;
      }
      continue;
    }
    start ??= day;
    previous = day;
  }

  if (start !== undefined && previous !== undefined) {
    uncovered.push({ from: start, to: previous });
  }

  return uncovered;
};

export class QueryHistory {
  private readonly weatherHistoryRepository: WeatherHistoryRepository;
  private readonly registerRequestedCell: RegisterRequestedCell;
  private readonly maxRangeDays: number;
  private readonly precision: number;
  private readonly lunarEphemeris: LunarEphemeris;
  private readonly logger: AppLogger;

  constructor({
    weatherHistoryRepository,
    registerRequestedCell,
    weatherHistoryMaxRangeDays,
    weatherGeohashPrecision,
    lunarEphemeris,
    logger
  }: QueryHistoryDependencies) {
    this.weatherHistoryRepository = weatherHistoryRepository;
    this.registerRequestedCell = registerRequestedCell;
    this.maxRangeDays = weatherHistoryMaxRangeDays;
    this.precision = weatherGeohashPrecision;
    this.lunarEphemeris = lunarEphemeris;
    this.logger = logger;
  }

  async execute(input: QueryHistoryInput): Promise<QueryHistoryResult> {
    if (input.latitude === undefined || input.longitude === undefined) {
      throw new CoordinatesRequiredError();
    }
    if (input.from === undefined || input.to === undefined) {
      throw new InvalidDateRangeError('<from> and <to> are required');
    }

    const coordinates = Coordinates.fromPrimitives({
      latitude: input.latitude,
      longitude: input.longitude
    });
    const range = DateRange.create({
      from: input.from,
      to: input.to,
      maxRangeDays: this.maxRangeDays
    });
    const cell = GeographicCell.fromCoordinates(coordinates, this.precision);

    const records = await this.weatherHistoryRepository.findInRange(
      cell.value,
      range.from,
      range.to
    );
    const coveredDates = new Set(records.map((record) => record.date));
    const uncovered = computeUncovered(range.eachDay(), coveredDates);

    const variables = input.variables ?? EMPTY_WEATHER_VARIABLE_SELECTION;
    const cellCoordinates = cell.coordinates.toPrimitives();

    await this.register(cell);

    return {
      cell: cell.value,
      coordinates: cellCoordinates,
      range: range.toPrimitives(),
      records,
      uncovered,
      variables,
      moonByDate: moonCalendar(
        this.lunarEphemeris,
        variables,
        cellCoordinates,
        records
      )
    };
  }

  private async register(cell: GeographicCell): Promise<void> {
    try {
      await this.registerRequestedCell.execute({
        cell: cell.value,
        coordinates: cell.coordinates.toPrimitives()
      });
    } catch (error) {
      this.logger.warn('Could not register weather cell', error, {
        cell: cell.value
      });
    }
  }
}
