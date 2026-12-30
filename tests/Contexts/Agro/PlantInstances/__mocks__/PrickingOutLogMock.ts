import type {
  PrickingOutLog,
  PrickingOutReport
} from '../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/PrickingOutLog.js';

export class PrickingOutLogMock implements PrickingOutLog {
  readonly reports: PrickingOutReport[] = [];

  record(report: PrickingOutReport): Promise<void> {
    this.reports.push(report);
    return Promise.resolve();
  }
}
