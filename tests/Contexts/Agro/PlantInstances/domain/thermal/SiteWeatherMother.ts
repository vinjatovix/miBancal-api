import type {
  DayTemperatures,
  ForecastDayTemperatures,
  SiteWeather,
  TypicalTemperatures
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';

type TypicalSource = DayTemperatures | ((day: CalendarDate) => DayTemperatures);

type SiteWeatherState = {
  readonly today: CalendarDate;
  readonly past: ReadonlyMap<string, DayTemperatures>;
  readonly forecast: readonly ForecastDayTemperatures[];
  readonly typical?: TypicalTemperatures;
};

const isList = (
  values: DayTemperatures | readonly DayTemperatures[]
): values is readonly DayTemperatures[] => Array.isArray(values);

export const day = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'day');

export const temperatures = (min: number, max: number): DayTemperatures => ({
  min,
  max
});

export class SiteWeatherMother {
  private constructor(private readonly state: SiteWeatherState) {}

  static on(today: string): SiteWeatherMother {
    return new SiteWeatherMother({
      today: day(today),
      past: new Map(),
      forecast: []
    });
  }

  withPastDays(days: ReadonlyMap<string, DayTemperatures>): SiteWeatherMother {
    return this.with({ past: new Map([...this.state.past, ...days]) });
  }

  withConstantPast(
    from: string,
    to: string,
    values: DayTemperatures
  ): SiteWeatherMother {
    const start = day(from);
    const days = new Map<string, DayTemperatures>();

    for (let offset = 0; offset <= start.daysUntil(day(to)); offset += 1) {
      days.set(start.addDays(offset).toString(), values);
    }

    return this.withPastDays(days);
  }

  withForecast(
    values: DayTemperatures | readonly DayTemperatures[],
    days = 16
  ): SiteWeatherMother {
    const list = isList(values)
      ? values
      : Array.from({ length: days }, () => values);

    return this.with({
      forecast: list.map((entry, offset) => ({
        day: this.state.today.addDays(offset),
        ...entry
      }))
    });
  }

  withForecastFrom(
    first: string,
    values: readonly DayTemperatures[]
  ): SiteWeatherMother {
    return this.with({
      forecast: values.map((entry, offset) => ({
        day: day(first).addDays(offset),
        ...entry
      }))
    });
  }

  withTypical(source: TypicalSource): SiteWeatherMother {
    return this.with({
      typical: {
        on: (date: CalendarDate): DayTemperatures =>
          typeof source === 'function' ? source(date) : source
      }
    });
  }

  build(): SiteWeather {
    const { today, past, forecast, typical } = this.state;

    return {
      today,
      forecast,
      ...(typical !== undefined && { typical }),
      pastOn: (date: CalendarDate): DayTemperatures | undefined =>
        past.get(date.toString())
    };
  }

  private with(overrides: Partial<SiteWeatherState>): SiteWeatherMother {
    return new SiteWeatherMother({ ...this.state, ...overrides });
  }
}
