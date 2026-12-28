import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';

export type ArrivalPrimitives = {
  arrivedAt: string;
  sownAtEstimated?: true;
};

export type ArrivalProps = {
  readonly arrivedAt: CalendarDate;
  readonly sownAtEstimated: boolean;
};

/** How a crop came from the garden of another owner. */
export class Arrival {
  private constructor(
    readonly arrivedAt: CalendarDate,
    readonly sownAtEstimated: boolean
  ) {}

  static create({ arrivedAt, sownAtEstimated }: ArrivalProps): Arrival {
    return new Arrival(arrivedAt, sownAtEstimated);
  }

  static fromPrimitives(primitives: ArrivalPrimitives): Arrival {
    return new Arrival(
      CalendarDate.parse(primitives.arrivedAt, 'arrival.arrivedAt'),
      primitives.sownAtEstimated === true
    );
  }

  withKnownSowingDay(): Arrival {
    return new Arrival(this.arrivedAt, false);
  }

  toPrimitives(): ArrivalPrimitives {
    return {
      arrivedAt: this.arrivedAt.toString(),
      ...(this.sownAtEstimated && { sownAtEstimated: true })
    };
  }
}
