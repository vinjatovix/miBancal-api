import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import {
  type CropStart,
  type CropStartChange,
  concernsTheLog,
  isSameStart
} from '../../domain/entities/types/index.js';

export type CropAfterAction = {
  readonly crop: PlantInstance;
  readonly startBefore?: CropStart | undefined;
  /** The request named the origin of the crop, even with the same value. */
  readonly savesSeedling?: boolean;
};

const unlessPlanned = (
  start: CropStart | undefined,
  today: CalendarDate
): CropStart | undefined =>
  start?.type === 'seedlingPlanting' && today.isBefore(start.day)
    ? undefined
    : start;

export const cropStartChangesOf = (
  crops: readonly CropAfterAction[],
  at: Date
): CropStartChange[] => {
  const today = CalendarDate.latestDayOnEarth(at);

  return crops.flatMap(({ crop, startBefore, savesSeedling = false }) => {
    const before = unlessPlanned(startBefore, today);
    const after = unlessPlanned(crop.start, today);
    const isForTheLog = savesSeedling
      ? concernsTheLog({ before, after })
      : !isSameStart(before, after);

    return isForTheLog
      ? [{ cropId: crop.id, plantId: crop.plantId, before, after }]
      : [];
  });
};
