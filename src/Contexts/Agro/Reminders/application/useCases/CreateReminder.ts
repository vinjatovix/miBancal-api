import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import type { CropView } from '../../domain/value-objects/ReminderTarget.js';
import { reminderInputMapper } from '../../mappers/reminderInputMapper.js';
import type { ActiveAnomalySlugReader } from '../queries/ActiveAnomalySlugReader.js';
import type { CreateReminderInput } from './interfaces/CreateReminderInput.js';

export type CreateReminderDependencies = {
  reminderRepository: ReminderRepository;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  anomalyReadRepository: ActiveAnomalySlugReader;
  clock: () => Date;
};

export class CreateReminder {
  private readonly reminderRepository: ReminderRepository;
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly anomalyReadRepository: ActiveAnomalySlugReader;
  private readonly clock: () => Date;

  constructor({
    reminderRepository,
    bedRepository,
    plantInstanceRepository,
    anomalyReadRepository,
    clock
  }: CreateReminderDependencies) {
    this.reminderRepository = reminderRepository;
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.anomalyReadRepository = anomalyReadRepository;
    this.clock = clock;
  }

  async execute(input: CreateReminderInput, actor: string): Promise<Reminder> {
    ensureFound(
      await this.bedRepository.findOwnedActiveById(input.bedId, input.userId),
      'Bed',
      input.bedId
    );

    const crop = await this.findCrop(input);
    const reminder = Reminder.plan(
      reminderInputMapper.toPlannedReminder(input, crop),
      actor,
      this.clock()
    );

    await this.ensureActiveAnomaly(reminder.anomalySlug);
    await this.reminderRepository.create(reminder);

    return reminder;
  }

  private async findCrop(
    input: CreateReminderInput
  ): Promise<CropView | undefined> {
    if (input.scope === 'bed' || input.plantInstanceId === undefined) {
      return undefined;
    }

    const crop = ensureFound(
      await this.plantInstanceRepository.findOwnedActiveById(
        input.plantInstanceId,
        input.userId
      ),
      'PlantInstance',
      input.plantInstanceId
    );

    return { id: crop.id, bedId: crop.bedId, growing: crop.isLiving() };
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
