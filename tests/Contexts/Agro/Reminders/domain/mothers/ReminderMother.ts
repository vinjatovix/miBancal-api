import {
  createBedId,
  randomBedId,
  type BedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import {
  createPlantInstanceId,
  randomPlantInstanceId,
  type PlantInstanceId
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderPrimitives.js';
import type { ReminderType } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import type { DismissalCode } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ResolutionCode.js';
import {
  createReminderId,
  randomReminderId
} from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { ReminderAnomalySlug } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderAnomalySlug.js';
import {
  type OutlookEntry,
  ReminderCause
} from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderCause.js';
import { ReminderTarget } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderTarget.js';
import {
  createUserId,
  randomUserId
} from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';

export type ReminderOverrides = Partial<
  Omit<ReminderPrimitives, 'scope' | 'plantInstanceIds' | 'metadata'>
> & {
  createdAt?: Date;
  updatedAt?: Date;
};

export type CropReminderOverrides = ReminderOverrides & {
  plantInstanceIds?: string[];
};

export type SystemReminderOverrides = {
  id?: string;
  userId?: string;
  bedId?: string;
  plantInstanceIds?: readonly string[];
  type?: ReminderType;
  scheduledDate?: string;
};

const CREATED_AT = new Date('2026-11-01T08:00:00.000Z');

const dayOf = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'scheduledDate');

export class ReminderMother {
  static readonly ACTOR = 'test-grower';
  static readonly DEFAULT_DAY = '2026-12-05';
  static readonly RESOLVED_AT = new Date('2026-12-04T10:00:00.000Z');
  static readonly SYSTEM_AT = new Date('2026-12-03T06:00:00.000Z');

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
      origin: 'user',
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
    overrides: CropReminderOverrides = {}
  ): ReminderPrimitives {
    const { plantInstanceIds = [randomPlantInstanceId()], ...rest } = overrides;

    return {
      ...ReminderMother.bedPrimitives(rest),
      scope: 'crops',
      plantInstanceIds
    };
  }

  static writtenBy(
    authors: Pick<ReminderPrimitives['metadata'], 'createdBy' | 'updatedBy'>,
    primitives: ReminderPrimitives = ReminderMother.bedPrimitives()
  ): Reminder {
    return Reminder.fromPrimitives({
      ...primitives,
      metadata: { ...primitives.metadata, ...authors }
    });
  }

  static pendingForBed(overrides: ReminderOverrides = {}): Reminder {
    return Reminder.fromPrimitives(ReminderMother.bedPrimitives(overrides));
  }

  static pendingForCrop(overrides: CropReminderOverrides = {}): Reminder {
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
    return ReminderMother.forCrops(bedId, [plantInstanceId], overrides);
  }

  static forCrops(
    bedId: BedId,
    plantInstanceIds: readonly PlantInstanceId[],
    overrides: ReminderOverrides = {}
  ): Reminder {
    return ReminderMother.pendingForCrop({
      bedId,
      plantInstanceIds: [...plantInstanceIds],
      ...overrides
    });
  }

  static systemFollowUp(
    previousReminderId: string,
    overrides: SystemReminderOverrides = {}
  ): Reminder {
    return ReminderMother.plannedBySystem(
      ReminderCause.followUp(createReminderId(previousReminderId)),
      overrides
    );
  }

  static systemAnomalyRisk(
    outlookEntry: OutlookEntry,
    anomalySlug: string,
    overrides: SystemReminderOverrides = {}
  ): Reminder {
    return ReminderMother.plannedBySystem(
      ReminderCause.anomalyRisk(outlookEntry),
      { type: 'treatment', ...overrides },
      ReminderAnomalySlug.create(anomalySlug)
    );
  }

  static deferred(
    days: readonly string[],
    overrides: ReminderOverrides = {}
  ): Reminder {
    const reminder = ReminderMother.pendingForBed(overrides);

    for (const day of days) {
      reminder.defer(dayOf(day), 'rain', ReminderMother.SYSTEM_AT);
    }

    return reminder;
  }

  static completedBySystem(overrides: ReminderOverrides = {}): Reminder {
    const reminder = ReminderMother.pendingForBed(overrides);
    reminder.completeBySystem(ReminderMother.SYSTEM_AT);

    return reminder;
  }

  static dismissedBySystem(
    code: DismissalCode,
    overrides: ReminderOverrides = {}
  ): Reminder {
    const reminder = ReminderMother.pendingForBed(overrides);
    reminder.dismissBySystem(code, ReminderMother.SYSTEM_AT);

    return reminder;
  }

  private static plannedBySystem(
    cause: ReminderCause,
    overrides: SystemReminderOverrides,
    anomalySlug?: ReminderAnomalySlug
  ): Reminder {
    const bedId = createBedId(overrides.bedId ?? randomBedId());

    return Reminder.planBySystem(
      {
        id: createReminderId(overrides.id ?? randomReminderId()),
        userId: createUserId(overrides.userId ?? randomUserId()),
        target:
          overrides.plantInstanceIds === undefined
            ? ReminderTarget.bed(bedId)
            : ReminderTarget.fromPrimitives({
                scope: 'crops',
                bedId,
                plantInstanceIds: overrides.plantInstanceIds.map(
                  createPlantInstanceId
                )
              }),
        type: overrides.type ?? 'watering',
        scheduledDate: dayOf(
          overrides.scheduledDate ?? ReminderMother.DEFAULT_DAY
        ),
        cause,
        ...(anomalySlug !== undefined && { anomalySlug })
      },
      CREATED_AT
    );
  }
}
