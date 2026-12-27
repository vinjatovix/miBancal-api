import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import type { CropView } from '../../domain/value-objects/ReminderTarget.js';
import { reminderInputMapper } from '../../mappers/reminderInputMapper.js';
import type { ActiveAnomalySlugReader } from '../queries/ActiveAnomalySlugReader.js';
import type { CreateReminderInput } from './interfaces/CreateReminderInput.js';

export type CreateReminderDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
  anomalyReadRepository: ActiveAnomalySlugReader;
  clock: () => Date;
};

export class CreateReminder {
  private readonly reminderRepository: ReminderRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly anomalyReadRepository: ActiveAnomalySlugReader;
  private readonly clock: () => Date;

  constructor({
    reminderRepository,
    gardenAccess,
    anomalyReadRepository,
    clock
  }: CreateReminderDependencies) {
    this.reminderRepository = reminderRepository;
    this.gardenAccess = gardenAccess;
    this.anomalyReadRepository = anomalyReadRepository;
    this.clock = clock;
  }

  async execute(input: CreateReminderInput, actor: string): Promise<Reminder> {
    const { ownerId } = await this.gardenAccess.openBed(
      input.bedId,
      input.userId
    );

    const crops = await this.findCrops(input);
    const reminder = Reminder.plan(
      reminderInputMapper.toPlannedReminder(
        { ...input, userId: ownerId },
        crops
      ),
      actor,
      this.clock()
    );

    await this.ensureActiveAnomaly(reminder.anomalySlug);
    await this.reminderRepository.create(reminder);

    return reminder;
  }

  private async findCrops(input: CreateReminderInput): Promise<CropView[]> {
    if (input.scope === 'bed' || input.plantInstanceIds === undefined) {
      return [];
    }

    const crops = await this.gardenAccess.openCrops(
      input.plantInstanceIds,
      input.userId
    );

    return crops.map(({ record: crop }) => ({
      id: crop.id,
      bedId: crop.bedId,
      growing: crop.isLiving()
    }));
  }

  private async ensureActiveAnomaly(slug: string | undefined): Promise<void> {
    if (slug === undefined) return;

    const found = await this.anomalyReadRepository.findExistingSlugs([slug]);
    if (found.includes(slug)) return;

    throw new InvalidArgumentException(
      `anomalySlug ${slug} must name an active anomaly`,
      { anomalySlug: 'must name an active anomaly' }
    );
  }
}
