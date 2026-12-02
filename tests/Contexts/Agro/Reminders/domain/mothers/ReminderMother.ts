import {
  randomBedId,
  type BedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import {
  randomPlantInstanceId,
  type PlantInstanceId
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderPrimitives.js';
import type { ReminderType } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';

export type ReminderOverrides = Partial<
  Omit<ReminderPrimitives, 'scope' | 'plantInstanceId' | 'metadata'>
> & {
  createdAt?: Date;
  updatedAt?: Date;
};

const CREATED_AT = new Date('2026-11-01T08:00:00.000Z');

export class ReminderMother {
  static readonly ACTOR = 'test-grower';
  static readonly DEFAULT_DAY = '2026-12-05';
  static readonly RESOLVED_AT = new Date('2026-12-04T10:00:00.000Z');

  static bedPrimitives(overrides: ReminderOverrides = {}): ReminderPrimitives {
    const { createdAt = CREATED_AT, updatedAt, ...fields } = overrides;

    return {
      id: randomReminderId(),
      userId: randomUserId(),
      scope: 'bed',
      bedId: randomBedId(),
      type: 'watering',
      scheduledDate: ReminderMother.DEFAULT_DAY,
      status: 'pending',
      metadata: {
        createdAt,
        createdBy: ReminderMother.ACTOR,
        updatedAt: updatedAt ?? createdAt,
        updatedBy: ReminderMother.ACTOR
      },
      version: 0,
      ...fields
    };
  }

  static cropPrimitives(
    overrides: ReminderOverrides & { plantInstanceId?: string } = {}
  ): ReminderPrimitives {
    const { plantInstanceId = randomPlantInstanceId(), ...rest } = overrides;

    return {
      ...ReminderMother.bedPrimitives(rest),
      scope: 'instance',
      plantInstanceId
    };
  }

  static pendingForBed(overrides: ReminderOverrides = {}): Reminder {
    return Reminder.fromPrimitives(ReminderMother.bedPrimitives(overrides));
  }

  static pendingForCrop(
    overrides: ReminderOverrides & { plantInstanceId?: string } = {}
  ): Reminder {
    return Reminder.fromPrimitives(ReminderMother.cropPrimitives(overrides));
  }

  static withNotes(notes: string, overrides: ReminderOverrides = {}): Reminder {
    return ReminderMother.pendingForBed({ notes, ...overrides });
  }

  static completed(overrides: ReminderOverrides = {}): Reminder {
    return ReminderMother.pendingForBed({
      status: 'completed',
      resolvedAt: ReminderMother.RESOLVED_AT,
      ...overrides
    });
  }

  static dismissed(overrides: ReminderOverrides = {}): Reminder {
    return ReminderMother.pendingForBed({
      status: 'dismissed',
      resolvedAt: ReminderMother.RESOLVED_AT,
      ...overrides
    });
  }

  static dismissedWithReason(
    reason: string,
    overrides: ReminderOverrides = {}
  ): Reminder {
    return ReminderMother.dismissed({ dismissedReason: reason, ...overrides });
  }

  static ofType(
    type: ReminderType,
    overrides: ReminderOverrides = {}
  ): Reminder {
    return ReminderMother.pendingForBed({ type, ...overrides });
  }

  static forBed(bedId: BedId, overrides: ReminderOverrides = {}): Reminder {
    return ReminderMother.pendingForBed({ bedId, ...overrides });
  }

  static forCrop(
    bedId: BedId,
    plantInstanceId: PlantInstanceId,
    overrides: ReminderOverrides = {}
  ): Reminder {
    return ReminderMother.pendingForCrop({
      bedId,
      plantInstanceId,
      ...overrides
    });
  }
}
