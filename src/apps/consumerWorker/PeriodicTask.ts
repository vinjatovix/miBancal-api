import type { AppLogger } from '../../Contexts/shared/plugins/index.js';

export type ScheduledInterval = { cancel: () => void };

export type ScheduleInterval = (
  callback: () => void,
  intervalMs: number
) => ScheduledInterval;

export const scheduleWithSetInterval: ScheduleInterval = (
  callback,
  intervalMs
) => {
  const timer = setInterval(callback, intervalMs);
  return {
    cancel: () => {
      clearInterval(timer);
    }
  };
};

export type PeriodicTaskDependencies = {
  /** Names the task in every log line, e.g. `Reconciliation sweep`. */
  name: string;
  intervalMs: number;
  run: () => Promise<Record<string, unknown>>;
  logger: AppLogger;
  scheduleInterval: ScheduleInterval;
};

/**
 * Runs a background job on an interval, one run at a time: a tick that finds
 * the previous run still going is skipped. A failed run is logged, never
 * thrown, so the next tick tries again.
 */
export class PeriodicTask {
  private readonly name: string;
  private readonly intervalMs: number;
  private readonly run: () => Promise<Record<string, unknown>>;
  private readonly logger: AppLogger;
  private readonly scheduleInterval: ScheduleInterval;

  private schedule: ScheduledInterval | undefined;
  private runInProgress: Promise<void> | undefined;

  constructor({
    name,
    intervalMs,
    run,
    logger,
    scheduleInterval
  }: PeriodicTaskDependencies) {
    this.name = name;
    this.intervalMs = intervalMs;
    this.run = run;
    this.logger = logger;
    this.scheduleInterval = scheduleInterval;
  }

  start(): void {
    this.schedule = this.scheduleInterval(() => {
      this.tick();
    }, this.intervalMs);
    this.logger.info(`${this.name} scheduled every ${this.intervalMs} ms`);
  }

  async stop(): Promise<void> {
    this.schedule?.cancel();
    this.schedule = undefined;
    await this.runInProgress;
  }

  private tick(): void {
    if (this.runInProgress) {
      this.logger.warn(`${this.name} still running; skipping this tick`);
      return;
    }

    this.runInProgress = this.run()
      .then((outcome) => {
        this.logger.info(`${this.name} completed`, outcome);
      })
      .catch((error: unknown) => {
        this.logger.error(`${this.name} failed`, error);
      })
      .finally(() => {
        this.runInProgress = undefined;
      });
  }
}
