import { patchField } from '../../../../../shared/domain/utils/patchField.js';
import { meanTemperatureBandOf } from './meanTemperatureBand.js';
import type {
  MeanTemperatureBandPrimitives,
  RiskSeasonChanges,
  RiskSeasonPrimitives
} from './types/index.js';
import {
  checkWholeWithin,
  requiredForNewBlock,
  riskSeasonRejection,
  SEASON_MONTH,
  SEASON_MONTH_COUNT,
  sourcesOf
} from './weatherRiskRejection.js';

type SeasonDraft = {
  readonly months: readonly number[];
  readonly meanTemperature: MeanTemperatureBandPrimitives;
  readonly approximate?: boolean | undefined;
  readonly sources?: readonly string[] | undefined;
};

const checkMonthCount = (months: readonly number[]): void => {
  if (
    months.length < SEASON_MONTH_COUNT.min ||
    months.length > SEASON_MONTH_COUNT.max
  ) {
    riskSeasonRejection.reject(
      'months',
      `must hold from ${SEASON_MONTH_COUNT.min} to ${SEASON_MONTH_COUNT.max} months`
    );
  }
};

const checkNoRepeatedMonth = (months: readonly number[]): void => {
  const repeated = months.findIndex(
    (month, index) => months.indexOf(month) !== index
  );
  if (repeated !== -1) {
    riskSeasonRejection.reject(`months.${repeated}`, 'cannot repeat a month');
  }
};

const sortedDistinctMonths = (months: readonly number[]): number[] => {
  checkMonthCount(months);
  months.forEach((month, index) =>
    checkWholeWithin(
      month,
      SEASON_MONTH,
      `months.${index}`,
      riskSeasonRejection
    )
  );
  checkNoRepeatedMonth(months);
  return [...months].sort((a, b) => a - b);
};

export class RiskSeason {
  private readonly months: number[];
  private readonly meanTemperature: MeanTemperatureBandPrimitives;
  private readonly approximate: boolean;
  private readonly sources?: string[];

  private constructor(draft: SeasonDraft) {
    this.months = sortedDistinctMonths(draft.months);
    this.meanTemperature = meanTemperatureBandOf(
      draft.meanTemperature,
      riskSeasonRejection
    );
    this.approximate = draft.approximate === true;
    const sources = sourcesOf(draft.sources, riskSeasonRejection);
    if (sources !== undefined) this.sources = sources;
  }

  static fromChanges(changes: RiskSeasonChanges): RiskSeason {
    const months =
      changes.months ?? requiredForNewBlock(riskSeasonRejection, 'months');
    const meanTemperature =
      changes.meanTemperature ??
      requiredForNewBlock(riskSeasonRejection, 'meanTemperature');
    return new RiskSeason({
      months,
      meanTemperature,
      approximate: changes.approximate ?? undefined,
      sources: changes.sources ?? undefined
    });
  }

  static fromPrimitives(primitives: RiskSeasonPrimitives): RiskSeason {
    return new RiskSeason(primitives);
  }

  update(changes: RiskSeasonChanges): RiskSeason {
    return new RiskSeason({
      months: changes.months ?? this.months,
      meanTemperature: changes.meanTemperature ?? this.meanTemperature,
      approximate: patchField(changes.approximate, this.approximate),
      sources: patchField(changes.sources, this.sources)
    });
  }

  toPrimitives(): RiskSeasonPrimitives {
    return {
      months: [...this.months],
      meanTemperature: { ...this.meanTemperature },
      ...(this.approximate && { approximate: true as const }),
      ...(this.sources !== undefined && { sources: [...this.sources] })
    };
  }
}
