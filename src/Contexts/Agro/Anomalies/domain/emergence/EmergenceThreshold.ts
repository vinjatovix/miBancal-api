import { emergenceText, rejectEmergenceField } from './emergenceRejection.js';
import {
  EMERGENCE_POINTS,
  type EmergencePoint,
  type EmergenceThresholdPrimitives
} from './types/index.js';

const checkPoint = (point: EmergencePoint, field: string): void => {
  if (!EMERGENCE_POINTS.includes(point)) {
    rejectEmergenceField(
      `${field}.point`,
      `must be one of: ${EMERGENCE_POINTS.join(', ')}`
    );
  }
};

const checkDegreeDays = (degreeDays: number, field: string): void => {
  if (!Number.isFinite(degreeDays) || degreeDays <= 0) {
    rejectEmergenceField(
      `${field}.degreeDays`,
      'must be a positive finite number'
    );
  }
};

export class EmergenceThreshold {
  private constructor(
    readonly point: EmergencePoint,
    readonly degreeDays: number,
    private readonly approximate: boolean,
    private readonly description: string | undefined
  ) {}

  static fromPrimitives(
    primitives: EmergenceThresholdPrimitives,
    index: number
  ): EmergenceThreshold {
    const field = `thresholds.${index}`;
    const { point, degreeDays, approximate, description } = primitives;
    checkPoint(point, field);
    checkDegreeDays(degreeDays, field);
    return new EmergenceThreshold(
      point,
      degreeDays,
      approximate === true,
      description === undefined
        ? undefined
        : emergenceText(description, `${field}.description`)
    );
  }

  toPrimitives(): EmergenceThresholdPrimitives {
    return {
      point: this.point,
      degreeDays: this.degreeDays,
      ...(this.approximate && { approximate: true }),
      ...(this.description !== undefined && { description: this.description })
    };
  }
}
