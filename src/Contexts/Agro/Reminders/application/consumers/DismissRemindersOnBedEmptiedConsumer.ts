import {
  type AppliedLogContext,
  IdempotentDomainEventConsumer,
  type KafkaDomainEventEnvelope,
  parseEventPayload
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { ProcessedEventsRepository } from '../../../../shared/domain/events/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import {
  plantInstanceRemovedFromBedPayloadSchema,
  plantInstanceTransplantedPayloadSchema
} from '../../../PlantInstances/application/events/index.js';
import { CropEndReason } from '../../../PlantInstances/domain/entities/types/index.js';
import {
  PlantInstanceRemoved,
  PlantInstanceTransplanted
} from '../../../PlantInstances/domain/events/index.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { dismissAllBySystem } from './dismissAllBySystem.js';

export type DismissRemindersOnBedEmptiedConsumerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  reminderRepository: ReminderRepository;
  unitOfWork: UnitOfWork;
  logger: AppLogger;
  clock: () => Date;
};

type LeftBed = {
  ownerId: string;
  bedId: string;
  reason?: string | undefined;
};

export class DismissRemindersOnBedEmptiedConsumer extends IdempotentDomainEventConsumer<LeftBed> {
  public readonly name = 'bed-emptied-reminder-dismissal';
  public readonly eventNames: ReadonlySet<string> = new Set([
    PlantInstanceRemoved.EVENT_NAME,
    PlantInstanceTransplanted.EVENT_NAME
  ]);

  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly clock: () => Date;

  constructor({
    processedEventsRepository,
    bedRepository,
    plantInstanceRepository,
    reminderRepository,
    unitOfWork,
    logger,
    clock
  }: DismissRemindersOnBedEmptiedConsumerDependencies) {
    super({ processedEventsRepository, unitOfWork, logger });
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.reminderRepository = reminderRepository;
    this.clock = clock;
  }

  protected interpret(envelope: KafkaDomainEventEnvelope): LeftBed {
    if (envelope.eventName === PlantInstanceTransplanted.EVENT_NAME) {
      const { ownerId, fromBedId } = parseEventPayload(
        plantInstanceTransplantedPayloadSchema,
        envelope
      );

      return { ownerId, bedId: fromBedId };
    }

    return parseEventPayload(
      plantInstanceRemovedFromBedPayloadSchema,
      envelope
    );
  }

  protected async apply(
    { ownerId, bedId, reason }: LeftBed,
    { occurredAt }: KafkaDomainEventEnvelope
  ): Promise<AppliedLogContext> {
    const bed = await this.bedRepository.findOwnedActiveById(bedId, ownerId);
    if (bed === null) return { skipped: 'bedDeleted' };

    if (await this.holdsCrops(bedId, ownerId)) {
      return { skipped: 'bedHoldsCrops' };
    }

    const eventInstant = new Date(occurredAt);
    const pending = await this.reminderRepository.findPendingForBed(
      ownerId,
      bedId
    );
    const candidateReminders = pending.filter(
      (reminder) =>
        reminder.dependsOnCrops() && reminder.wasPlannedBefore(eventInstant)
    );

    const hasThinning = candidateReminders.some(
      (reminder) => reminder.type === 'thinning'
    );
    const keepThinning =
      hasThinning &&
      (reason === CropEndReason.THINNED ||
        (await this.plantInstanceRepository.hasCropRemovedAsThinnedSince(
          bedId,
          ownerId,
          eventInstant
        )));

    const dismissedReminders = await dismissAllBySystem(
      candidateReminders.filter(
        (reminder) => reminder.type !== 'thinning' || !keepThinning
      ),
      'bedEmptied',
      this.clock(),
      this.reminderRepository
    );

    return { dismissedReminders };
  }

  private async holdsCrops(bedId: string, ownerId: string): Promise<boolean> {
    const remaining = await this.plantInstanceRepository.findActiveRefsByBedIds(
      [bedId],
      ownerId
    );

    return remaining.length > 0;
  }
}
