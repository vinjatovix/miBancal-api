import {
  ARCHIVE_BUDGET_LOOKBACK_MS,
  ArchiveBudget,
  type ArchiveBudgetLimits,
  type ArchiveSpendingRepository,
  type ArchiveWork
} from '../domain/index.js';

export type ArchiveSpendingRequest = {
  cost: number;
  cell: string;
  work: ArchiveWork;
};

export type ArchiveAdmission = 'send' | 'stop';

export type ArchiveSpendingGateDependencies = {
  archiveSpendingRepository: ArchiveSpendingRepository;
  clock: () => Date;
  sleep: (ms: number) => Promise<void>;
  archiveBudgetLimits: ArchiveBudgetLimits;
};

export class ArchiveSpendingGate {
  private readonly archiveSpendingRepository: ArchiveSpendingRepository;
  private readonly clock: () => Date;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly limits: ArchiveBudgetLimits;
  private budget: ArchiveBudget;
  private spent = 0;

  constructor({
    archiveSpendingRepository,
    clock,
    sleep,
    archiveBudgetLimits
  }: ArchiveSpendingGateDependencies) {
    this.archiveSpendingRepository = archiveSpendingRepository;
    this.clock = clock;
    this.sleep = sleep;
    this.limits = archiveBudgetLimits;
    this.budget = new ArchiveBudget(archiveBudgetLimits);
  }

  async open(): Promise<void> {
    const since = new Date(this.clock().getTime() - ARCHIVE_BUDGET_LOOKBACK_MS);
    const recent = await this.archiveSpendingRepository.findSince(since);
    this.budget = new ArchiveBudget(this.limits, recent);
    this.spent = 0;
  }

  async admit(request: ArchiveSpendingRequest): Promise<ArchiveAdmission> {
    let decision = this.budget.decide(request.cost, this.clock());
    while (decision.kind === 'wait') {
      await this.sleep(decision.ms);
      decision = this.budget.decide(request.cost, this.clock());
    }
    if (decision.kind === 'stop') {
      return 'stop';
    }
    await this.recordSpending(request);
    return 'send';
  }

  spentInRun(): number {
    return this.spent;
  }

  remainingToday(): number {
    return this.budget.remainingToday(this.clock());
  }

  private async recordSpending({
    cost,
    cell,
    work
  }: ArchiveSpendingRequest): Promise<void> {
    const entry = { at: this.clock(), cost, cell, work };
    this.budget.record(entry);
    this.spent += cost;
    await this.archiveSpendingRepository.record(entry);
  }
}
