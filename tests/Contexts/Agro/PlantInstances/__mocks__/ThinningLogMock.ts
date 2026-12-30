import type {
  ThinningLog,
  ThinningReport
} from '../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/ThinningLog.js';

export class ThinningLogMock implements ThinningLog {
  readonly reports: ThinningReport[] = [];

  record(report: ThinningReport): Promise<void> {
    this.reports.push(report);
    return Promise.resolve();
  }
}
