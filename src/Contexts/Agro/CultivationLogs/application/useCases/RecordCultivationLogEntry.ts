import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { LogEntryComposer } from '../services/LogEntryComposer.js';
import type { RecordCultivationLogEntryInput } from './interfaces/RecordCultivationLogEntryInput.js';

export type RecordCultivationLogEntryDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  logEntryComposer: LogEntryComposer;
  eventBus: EventBus;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

export class RecordCultivationLogEntry {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly logEntryComposer: LogEntryComposer;
  private readonly eventBus: EventBus;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    cultivationLogEntryRepository,
    logEntryComposer,
    eventBus,
    unitOfWork,
    clock
  }: RecordCultivationLogEntryDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.logEntryComposer = logEntryComposer;
    this.eventBus = eventBus;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    input: RecordCultivationLogEntryInput
  ): Promise<CultivationLogEntry> {
    const entry = CultivationLogEntry.record(
      await this.logEntryComposer.compose(input, this.clock())
    );
    await this.storeAndAnnounce(entry);

    return entry;
  }

  private async storeAndAnnounce(entry: CultivationLogEntry): Promise<void> {
    // Pulled before `run` because the unit of work may retry its callback; a
    // second attempt would drain an empty buffer and store the entry with no
    // event.
    const events = entry.pullDomainEvents();

    await this.unitOfWork.run(async () => {
      await this.cultivationLogEntryRepository.create(entry);
      await this.eventBus.publish(events);
    });
  }
}
