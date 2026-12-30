import type {
  SowingLog,
  SowingReport
} from '../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/SowingLog.js';

export class SowingLogMock implements SowingLog {
  readonly reports: SowingReport[] = [];

  follow(report: SowingReport): Promise<void> {
    this.reports.push(report);
    return Promise.resolve();
  }
}
