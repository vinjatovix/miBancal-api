import type {
  DayTemperatures,
  DayWeather,
  ForecastDayTemperatures,
  SiteWeather,
  TypicalTemperatures
} from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';

type TypicalSource = DayTemperatures | ((day: CalendarDate) => DayTemperatures);

type SiteWeatherState = {
  readonly today: CalendarDate;
  readonly past: ReadonlyMap<string, DayTemperatures>;
  readonly forecast: readonly ForecastDayTemperatures[];
  readonly typical?: TypicalTemperatures;
  readonly weather: ReadonlyMap<string, DayWeather>;
  readonly lastForecastDay?: CalendarDate;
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
      forecast: [],
      weather: new Map()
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

  withDayWeather(days: ReadonlyMap<string, DayWeather>): SiteWeatherMother {
    return this.with({ weather: new Map([...this.state.weather, ...days]) });
  }

  withLastForecastDay(value: string): SiteWeatherMother {
    return this.with({ lastForecastDay: day(value) });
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
    const { today, past, forecast, typical, weather } = this.state;
    const lastForecastDay = this.state.lastForecastDay ?? forecast.at(-1)?.day;
    const temperaturesOn = (date: CalendarDate): DayWeather | undefined => {
      const found =
        past.get(date.toString()) ??
        forecast.find(({ day: forecastDay }) => forecastDay.equals(date));
      return found === undefined
        ? undefined
        : { min: found.min, max: found.max };
    };

    return {
      today,
      forecast,
      ...(typical !== undefined && { typical }),
      ...(lastForecastDay !== undefined && { lastForecastDay }),
      pastOn: (date: CalendarDate): DayTemperatures | undefined =>
        past.get(date.toString()),
      weatherOn: (date: CalendarDate): DayWeather | undefined =>
        weather.get(date.toString()) ?? temperaturesOn(date)
    };
  }

  private with(overrides: Partial<SiteWeatherState>): SiteWeatherMother {
    return new SiteWeatherMother({ ...this.state, ...overrides });
  }
}
