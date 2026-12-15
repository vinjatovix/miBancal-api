import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';

export type BoughtSeedlingPrimitives = {
  plantedAt: string;
  sownAtEstimated?: true;
};

export type BoughtSeedlingProps = {
  readonly plantedAt: CalendarDate;
  readonly sownAtEstimated: boolean;
};

export class BoughtSeedling {
  private constructor(
    readonly plantedAt: CalendarDate,
    readonly sownAtEstimated: boolean
  ) {}

  static create({
    plantedAt,
    sownAtEstimated
  }: BoughtSeedlingProps): BoughtSeedling {
    return new BoughtSeedling(plantedAt, sownAtEstimated);
  }

  static fromPrimitives(primitives: BoughtSeedlingPrimitives): BoughtSeedling {
    return new BoughtSeedling(
      CalendarDate.parse(primitives.plantedAt, 'boughtSeedling.plantedAt'),
      primitives.sownAtEstimated === true
    );
  }

  toPrimitives(): BoughtSeedlingPrimitives {
    return {
      plantedAt: this.plantedAt.toString(),
      ...(this.sownAtEstimated && { sownAtEstimated: true })
    };
  }
}
