import type {
  CropMoveLog,
  CropMoveReport
} from '../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/CropMoveLog.js';

export class CropMoveLogMock implements CropMoveLog {
  readonly reports: CropMoveReport[] = [];

  record(report: CropMoveReport): Promise<void> {
    this.reports.push(report);
    return Promise.resolve();
  }
}
