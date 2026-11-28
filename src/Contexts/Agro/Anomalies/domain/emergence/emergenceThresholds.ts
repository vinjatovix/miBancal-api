import { rejectEmergenceField } from './emergenceRejection.js';
import { EmergenceThreshold } from './EmergenceThreshold.js';
import {
  EMERGENCE_POINTS,
  type EmergenceThresholdPrimitives
} from './types/index.js';

const THRESHOLDS_MAX = EMERGENCE_POINTS.length;

const positionOf = ({ point }: EmergenceThreshold): number =>
  EMERGENCE_POINTS.indexOf(point);

const checkFollows = (
  previous: EmergenceThreshold,
  next: EmergenceThreshold,
  index: number
): void => {
  if (positionOf(next) <= positionOf(previous)) {
    rejectEmergenceField(
      `thresholds.${index}.point`,
      'must come after the previous point, in the order start, peak, end'
    );
  }
  if (next.degreeDays <= previous.degreeDays) {
    rejectEmergenceField(
      `thresholds.${index}.degreeDays`,
      'must be greater than the previous threshold'
    );
  }
};

const checkProgression = (thresholds: readonly EmergenceThreshold[]): void => {
  if (thresholds[0]?.point !== 'start') {
    rejectEmergenceField('thresholds.0.point', 'must be start: first adults');
  }
  thresholds.forEach((threshold, index) => {
    const previous = thresholds[index - 1];
    if (previous !== undefined) checkFollows(previous, threshold, index);
  });
};

export const emergenceThresholdsOf = (
  primitives: readonly EmergenceThresholdPrimitives[]
): EmergenceThreshold[] => {
  if (primitives.length === 0 || primitives.length > THRESHOLDS_MAX) {
    rejectEmergenceField(
      'thresholds',
      `must have between 1 and ${THRESHOLDS_MAX} thresholds`
    );
  }
  const thresholds = primitives.map((threshold, index) =>
    EmergenceThreshold.fromPrimitives(threshold, index)
  );
  checkProgression(thresholds);
  return thresholds;
};
