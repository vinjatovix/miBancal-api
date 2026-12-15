import {
  CellClimatology,
  type ClimatologyPeriod
} from '../../../../../src/Contexts/Weather/Climatology/domain/index.js';
import { TemperatureSamplesMother } from './TemperatureSamplesMother.js';

export type CellClimatologySeed = {
  cell?: string;
  period?: ClimatologyPeriod;
  computedAt?: Date;
  min?: number;
  max?: number;
};

const DEFAULT_PERIOD: ClimatologyPeriod = {
  from: '2021-11-21',
  to: '2026-11-20'
};

export const CellClimatologyMother = {
  computed: ({
    cell = 'ezjmgt',
    period = DEFAULT_PERIOD,
    computedAt = new Date('2026-11-25T09:00:00.000Z'),
    min = 5,
    max = 15
  }: CellClimatologySeed = {}): CellClimatology => {
    const climatology = CellClimatology.compute({
      cell,
      period,
      samples: TemperatureSamplesMother.constant(period.from, period.to, {
        min,
        max
      }),
      computedAt
    });
    if (climatology === undefined) {
      throw new TypeError('constant samples over a period always give a table');
    }
    return climatology;
  }
};
