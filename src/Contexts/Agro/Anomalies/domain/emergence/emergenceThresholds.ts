import { rejectEmergenceField } from './emergenceRejection.js';
import { EmergenceThreshold } from './EmergenceThreshold.js';
import {
  EMERGENCE_POINTS,
  type EmergenceThresholdPrimitives
} from './types/index.js';

const THRESHOLDS_MAX = EMERGENCE_POINTS.length;

export type FlightThresholds = readonly [
  EmergenceThreshold,
  ...EmergenceThreshold[]
];

const positionOf = ({ point }: EmergenceThreshold): number =>
  EMERGENCE_POINTS.indexOf(point);

const checkFollows = (
  previous: EmergenceThreshold,
  next: EmergenceThreshold,
  field: string
): void => {
  if (positionOf(next) <= positionOf(previous)) {
    rejectEmergenceField(
      `${field}.point`,
      'must come after the previous point, in the order start, peak, end'
    );
  }
  if (next.degreeDays <= previous.degreeDays) {
    rejectEmergenceField(
      `${field}.degreeDays`,
      'must be greater than the previous threshold'
    );
  }
};

const startOf = (
  thresholds: readonly EmergenceThreshold[],
  prefix: string
): EmergenceThreshold => {
  const [first] = thresholds;
  if (first?.point !== 'start') {
    return rejectEmergenceField(
      `${prefix}.0.point`,
      'must be start: first adults'
    );
  }
  return first;
};

const checkProgression = (
  thresholds: readonly EmergenceThreshold[],
  prefix: string
): void => {
  thresholds.forEach((threshold, index) => {
    const previous = thresholds[index - 1];
    if (previous !== undefined) {
      checkFollows(previous, threshold, `${prefix}.${index}`);
    }
  });
};

export const emergenceThresholdsOf = (
  primitives: readonly EmergenceThresholdPrimitives[],
  prefix: string
): FlightThresholds => {
  if (primitives.length === 0 || primitives.length > THRESHOLDS_MAX) {
    rejectEmergenceField(
      prefix,
      `must have between 1 and ${THRESHOLDS_MAX} thresholds`
    );
  }
  const thresholds = primitives.map((threshold, index) =>
    EmergenceThreshold.fromPrimitives(threshold, `${prefix}.${index}`)
  );
  const start = startOf(thresholds, prefix);
  checkProgression(thresholds, prefix);
  return [start, ...thresholds.slice(1)];
};
