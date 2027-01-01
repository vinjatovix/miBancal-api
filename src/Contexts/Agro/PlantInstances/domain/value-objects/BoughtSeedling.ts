import { boundedText } from '../../../../../shared/domain/utils/boundedText.js';
import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';

export const NURSERY_NAME_MAX_LENGTH = 100;

export type BoughtSeedlingPrimitives = {
  plantedAt: string;
  sownAtEstimated?: true;
  nursery?: string;
};

export type BoughtSeedlingProps = {
  readonly plantedAt: CalendarDate;
  readonly sownAtEstimated: boolean;
  readonly nursery?: string | undefined;
};

export const nurseryName = (value: string, field: string): string =>
  boundedText(value, field, NURSERY_NAME_MAX_LENGTH);

export class BoughtSeedling {
  private constructor(
    readonly plantedAt: CalendarDate,
    readonly sownAtEstimated: boolean,
    readonly nursery: string | undefined
  ) {}

  static create({
    plantedAt,
    sownAtEstimated,
    nursery
  }: BoughtSeedlingProps): BoughtSeedling {
    return new BoughtSeedling(
      plantedAt,
      sownAtEstimated,
      nursery === undefined
        ? undefined
        : nurseryName(nursery, 'boughtSeedling.nursery')
    );
  }

  static fromPrimitives(primitives: BoughtSeedlingPrimitives): BoughtSeedling {
    return BoughtSeedling.create({
      plantedAt: CalendarDate.parse(
        primitives.plantedAt,
        'boughtSeedling.plantedAt'
      ),
      sownAtEstimated: primitives.sownAtEstimated === true,
      nursery: primitives.nursery
    });
  }

  toPrimitives(): BoughtSeedlingPrimitives {
    return {
      plantedAt: this.plantedAt.toString(),
      ...(this.sownAtEstimated && { sownAtEstimated: true }),
      ...(this.nursery !== undefined && { nursery: this.nursery })
    };
  }
}
