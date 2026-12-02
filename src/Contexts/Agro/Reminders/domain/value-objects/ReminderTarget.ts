import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import type { BedId } from '../../../Beds/domain/BedId.js';
import type { PlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import type { ReminderScope } from '../entities/types/ReminderScope.js';

export type ReminderTargetPrimitives =
  | { scope: 'bed'; bedId: string }
  | { scope: 'instance'; bedId: string; plantInstanceId: string };

export type StoredReminderTarget = {
  scope: ReminderScope;
  bedId: BedId;
  plantInstanceId?: PlantInstanceId;
};

export type CropView = {
  id: PlantInstanceId;
  bedId: BedId;
  growing: boolean;
};

type TargetState =
  | { scope: 'bed'; bedId: BedId }
  | { scope: 'instance'; bedId: BedId; plantInstanceId: PlantInstanceId };

const rejectCrop = (rule: string): never => {
  throw new InvalidArgumentException(`plantInstanceId ${rule}`, {
    plantInstanceId: rule
  });
};

export class ReminderTarget {
  private constructor(private readonly state: TargetState) {}

  static bed(bedId: BedId): ReminderTarget {
    return new ReminderTarget({ scope: 'bed', bedId });
  }

  static crop(bedId: BedId, crop: CropView): ReminderTarget {
    if (crop.bedId !== bedId) {
      rejectCrop('must live in the reminder bed');
    }

    if (!crop.growing) {
      throw new DomainConflictException(
        `Crop ${crop.id} no longer grows: it is harvested or dead`
      );
    }

    return new ReminderTarget({
      scope: 'instance',
      bedId,
      plantInstanceId: crop.id
    });
  }

  static fromPrimitives(stored: StoredReminderTarget): ReminderTarget {
    switch (stored.scope) {
      case 'bed':
        return ReminderTarget.storedBed(stored);
      case 'instance':
        return ReminderTarget.storedCrop(stored);
    }
  }

  private static storedBed(stored: StoredReminderTarget): ReminderTarget {
    if (stored.plantInstanceId !== undefined) {
      rejectCrop('must be absent when the scope is bed');
    }

    return ReminderTarget.bed(stored.bedId);
  }

  private static storedCrop(stored: StoredReminderTarget): ReminderTarget {
    if (stored.plantInstanceId === undefined) {
      return rejectCrop('is required when the scope is instance');
    }

    return new ReminderTarget({
      scope: 'instance',
      bedId: stored.bedId,
      plantInstanceId: stored.plantInstanceId
    });
  }

  get scope(): ReminderScope {
    return this.state.scope;
  }

  get bedId(): BedId {
    return this.state.bedId;
  }

  get plantInstanceId(): PlantInstanceId | undefined {
    return this.state.scope === 'instance'
      ? this.state.plantInstanceId
      : undefined;
  }

  toPrimitives(): ReminderTargetPrimitives {
    return { ...this.state };
  }
}
