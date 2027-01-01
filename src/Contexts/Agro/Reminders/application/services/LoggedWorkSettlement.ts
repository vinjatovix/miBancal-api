import type { Reminder } from '../../domain/entities/Reminder.js';
import type { LoggedEntry } from '../../domain/LoggedAction.js';
import type { LoggedWorkLedger } from './LoggedWorkLedger.js';
import type {
  CompletedWaterings,
  NextWateringPlanner
} from './NextWateringPlanner.js';

export type LoggedWorkSettlementDependencies = {
  loggedWorkLedger: LoggedWorkLedger;
  nextWateringPlanner: NextWateringPlanner;
};

export type WateringContext = Pick<
  CompletedWaterings,
  'work' | 'groups' | 'laterWork'
>;

export type WorkToSettle = Omit<CompletedWaterings, keyof WateringContext> & {
  wateringContext: () => Promise<WateringContext>;
};

export class LoggedWorkSettlement {
  private readonly loggedWorkLedger: LoggedWorkLedger;
  private readonly nextWateringPlanner: NextWateringPlanner;

  constructor({
    loggedWorkLedger,
    nextWateringPlanner
  }: LoggedWorkSettlementDependencies) {
    this.loggedWorkLedger = loggedWorkLedger;
    this.nextWateringPlanner = nextWateringPlanner;
  }

  async settle({
    wateringContext,
    ...settled
  }: WorkToSettle): Promise<Reminder[]> {
    const { entry } = settled;
    await this.loggedWorkLedger.noteDay(entry);
    if (entry.type !== 'watering') return [];

    const planned = await this.nextWateringPlanner.plan({
      ...settled,
      ...(await wateringContext())
    });
    await this.loggedWorkLedger.note(entry);

    return planned;
  }

  /** For work that plans nothing. Without it, older work written by hand later would plan once more. */
  async note(entry: LoggedEntry): Promise<void> {
    await this.loggedWorkLedger.noteDay(entry);
    if (entry.type === 'watering') await this.loggedWorkLedger.note(entry);
  }
}
