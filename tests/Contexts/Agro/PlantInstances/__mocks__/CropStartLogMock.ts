import type {
  CropStartLog,
  CropStartReport
} from '../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/CropStartLog.js';

export class CropStartLogMock implements CropStartLog {
  readonly reports: CropStartReport[] = [];

  follow(report: CropStartReport): Promise<void> {
    this.reports.push(report);
    return Promise.resolve();
  }
}
