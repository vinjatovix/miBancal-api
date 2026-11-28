import { daysInMonth } from './daysInMonth.js';
import { rejectEmergenceField } from './emergenceRejection.js';
import type { EmergenceCountFromPrimitives } from './types/index.js';

const A_COMMON_YEAR = 2001;

const isWithin = (value: number, max: number): boolean =>
  Number.isInteger(value) && value >= 1 && value <= max;

export class EmergenceCountFrom {
  private constructor(
    private readonly month: number,
    private readonly day: number
  ) {}

  static fromPrimitives({
    month,
    day
  }: EmergenceCountFromPrimitives): EmergenceCountFrom {
    if (!isWithin(month, 12)) {
      rejectEmergenceField('countFrom.month', 'must be a month from 1 to 12');
    }
    const lastDay = daysInMonth(A_COMMON_YEAR, month);
    if (!isWithin(day, lastDay)) {
      rejectEmergenceField(
        'countFrom.day',
        `must be a day that exists every year, from 1 to ${lastDay}`
      );
    }
    return new EmergenceCountFrom(month, day);
  }

  toPrimitives(): EmergenceCountFromPrimitives {
    return { month: this.month, day: this.day };
  }
}
