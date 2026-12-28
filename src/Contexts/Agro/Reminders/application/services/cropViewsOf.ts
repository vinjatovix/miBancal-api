import type { PlantInstance } from '../../../PlantInstances/domain/entities/PlantInstance.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { CropView } from '../../domain/value-objects/ReminderTarget.js';

/** The stored crops of the set; the target knows what a missing one means. */
export const cropViewsOf = (
  { target }: Reminder,
  crops: ReadonlyMap<string, PlantInstance>
): CropView[] =>
  (target.plantInstanceIds ?? []).flatMap((id) => {
    const crop = crops.get(id);

    return crop === undefined
      ? []
      : [{ id, bedId: crop.bedId, growing: crop.isLiving() }];
  });
