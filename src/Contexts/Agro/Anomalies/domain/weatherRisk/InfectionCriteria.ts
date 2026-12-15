import { patchField } from '../../../../../shared/domain/utils/patchField.js';
import { meanTemperatureBandOf } from './meanTemperatureBand.js';
import type {
  InfectionCriteriaChanges,
  InfectionCriteriaPrimitives,
  MeanTemperatureBandPrimitives
} from './types/index.js';
import {
  checkWholeWithin,
  checkWithin,
  INFECTION_CONSECUTIVE_DAYS,
  INFECTION_HUMID_HOURS,
  infectionCriteriaRejection,
  MINIMUM_PRECIPITATION_MAX,
  rejectBlock,
  requiredForNewBlock,
  sourcesOf,
  WEATHER_RISK_TEMPERATURE
} from './weatherRiskRejection.js';

type CriteriaDraft = {
  readonly minimumTemperature?: number | undefined;
  readonly meanTemperature?: MeanTemperatureBandPrimitives | undefined;
  readonly humidHours?: number | undefined;
  readonly minimumPrecipitation?: number | undefined;
  readonly consecutiveDays: number;
  readonly approximate?: boolean | undefined;
  readonly sources?: readonly string[] | undefined;
};

const BLOCK = 'infectionCriteria';

const assertHasTemperatureRequirement = ({
  minimumTemperature,
  meanTemperature
}: CriteriaDraft): void => {
  if (minimumTemperature === undefined && meanTemperature === undefined) {
    rejectBlock(
      BLOCK,
      'needs a minimum temperature or a mean temperature band'
    );
  }
};

const assertHasMoistureRequirement = ({
  humidHours,
  minimumPrecipitation
}: CriteriaDraft): void => {
  if (humidHours === undefined && minimumPrecipitation === undefined) {
    rejectBlock(BLOCK, 'needs humid hours or a minimum precipitation');
  }
};

const humidHoursOf = (value: number): number =>
  checkWholeWithin(
    value,
    INFECTION_HUMID_HOURS,
    'humidHours',
    infectionCriteriaRejection
  );

const minimumPrecipitationOf = (value: number): number => {
  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    value > MINIMUM_PRECIPITATION_MAX
  ) {
    infectionCriteriaRejection.reject(
      'minimumPrecipitation',
      `must be above 0 and at most ${MINIMUM_PRECIPITATION_MAX} mm`
    );
  }
  return value;
};

const minimumTemperatureOf = (value: number): number =>
  checkWithin(
    value,
    WEATHER_RISK_TEMPERATURE,
    'minimumTemperature',
    '°C',
    infectionCriteriaRejection
  );

export class InfectionCriteria {
  private readonly minimumTemperature?: number;
  private readonly meanTemperature?: MeanTemperatureBandPrimitives;
  private readonly humidHours?: number;
  private readonly minimumPrecipitation?: number;
  private readonly consecutiveDays: number;
  private readonly approximate: boolean;
  private readonly sources?: string[];

  private constructor(draft: CriteriaDraft) {
    assertHasTemperatureRequirement(draft);
    assertHasMoistureRequirement(draft);
    if (draft.minimumTemperature !== undefined) {
      this.minimumTemperature = minimumTemperatureOf(draft.minimumTemperature);
    }
    if (draft.meanTemperature !== undefined) {
      this.meanTemperature = meanTemperatureBandOf(
        draft.meanTemperature,
        infectionCriteriaRejection
      );
    }
    if (draft.humidHours !== undefined) {
      this.humidHours = humidHoursOf(draft.humidHours);
    }
    if (draft.minimumPrecipitation !== undefined) {
      this.minimumPrecipitation = minimumPrecipitationOf(
        draft.minimumPrecipitation
      );
    }
    this.consecutiveDays = checkWholeWithin(
      draft.consecutiveDays,
      INFECTION_CONSECUTIVE_DAYS,
      'consecutiveDays',
      infectionCriteriaRejection
    );
    this.approximate = draft.approximate === true;
    const sources = sourcesOf(draft.sources, infectionCriteriaRejection);
    if (sources !== undefined) this.sources = sources;
  }

  static fromChanges(changes: InfectionCriteriaChanges): InfectionCriteria {
    const consecutiveDays =
      changes.consecutiveDays ??
      requiredForNewBlock(infectionCriteriaRejection, 'consecutiveDays');
    return new InfectionCriteria({
      minimumTemperature: changes.minimumTemperature ?? undefined,
      meanTemperature: changes.meanTemperature ?? undefined,
      humidHours: changes.humidHours ?? undefined,
      minimumPrecipitation: changes.minimumPrecipitation ?? undefined,
      consecutiveDays,
      approximate: changes.approximate ?? undefined,
      sources: changes.sources ?? undefined
    });
  }

  static fromPrimitives(
    primitives: InfectionCriteriaPrimitives
  ): InfectionCriteria {
    return new InfectionCriteria(primitives);
  }

  update(changes: InfectionCriteriaChanges): InfectionCriteria {
    return new InfectionCriteria({
      minimumTemperature: patchField(
        changes.minimumTemperature,
        this.minimumTemperature
      ),
      meanTemperature: patchField(
        changes.meanTemperature,
        this.meanTemperature
      ),
      humidHours: patchField(changes.humidHours, this.humidHours),
      minimumPrecipitation: patchField(
        changes.minimumPrecipitation,
        this.minimumPrecipitation
      ),
      consecutiveDays: changes.consecutiveDays ?? this.consecutiveDays,
      approximate: patchField(changes.approximate, this.approximate),
      sources: patchField(changes.sources, this.sources)
    });
  }

  toPrimitives(): InfectionCriteriaPrimitives {
    return {
      ...(this.minimumTemperature !== undefined && {
        minimumTemperature: this.minimumTemperature
      }),
      ...(this.meanTemperature !== undefined && {
        meanTemperature: { ...this.meanTemperature }
      }),
      ...(this.humidHours !== undefined && { humidHours: this.humidHours }),
      ...(this.minimumPrecipitation !== undefined && {
        minimumPrecipitation: this.minimumPrecipitation
      }),
      consecutiveDays: this.consecutiveDays,
      ...(this.approximate && { approximate: true as const }),
      ...(this.sources !== undefined && { sources: [...this.sources] })
    };
  }
}
