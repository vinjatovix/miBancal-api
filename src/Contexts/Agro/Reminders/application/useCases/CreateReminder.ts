import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import type { CropView } from '../../domain/value-objects/ReminderTarget.js';
import { reminderInputMapper } from '../../mappers/reminderInputMapper.js';
import type { CreateReminderInput } from './interfaces/CreateReminderInput.js';

export type CreateReminderDependencies = {
  reminderRepository: ReminderRepository;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  clock: () => Date;
};

export class CreateReminder {
  private readonly reminderRepository: ReminderRepository;
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly clock: () => Date;

  constructor({
    reminderRepository,
    bedRepository,
    plantInstanceRepository,
    clock
  }: CreateReminderDependencies) {
    this.reminderRepository = reminderRepository;
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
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
}
