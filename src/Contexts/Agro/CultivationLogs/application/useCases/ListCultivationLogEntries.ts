import type { CultivationLogPage } from '../../domain/entities/CultivationLogPage.js';
import {
  type CultivationLogDirection,
  type CultivationLogPageQuery,
  DEFAULT_LOG_DIRECTION
} from '../../domain/entities/types/index.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';

export type ListCultivationLogEntriesDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
};

export type ListCultivationLogEntriesInput = Omit<
  CultivationLogPageQuery,
  'direction'
> & { direction?: CultivationLogDirection };

export type ListedCultivationLog = {
  page: CultivationLogPage;
  direction: CultivationLogDirection;
};

export class ListCultivationLogEntries {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;

  constructor({
    cultivationLogEntryRepository
  }: ListCultivationLogEntriesDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
  }

  async execute(
    userId: string,
    {
      direction = DEFAULT_LOG_DIRECTION,
      ...options
    }: ListCultivationLogEntriesInput
  ): Promise<ListedCultivationLog> {
    const page = await this.cultivationLogEntryRepository.findPageOwnedBy(
      userId,
      { ...options, direction }
    );

    return { page, direction };
  }
}
