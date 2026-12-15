import { personalDataExportFileName } from '../../../../../src/apps/agroApi/controllers/Users/personalDataExportFileName.js';

describe('personalDataExportFileName', () => {
  it('names the file with the UTC day of the export', () => {
    expect(personalDataExportFileName('2026-12-10T09:30:00.000Z')).toBe(
      'agro-data-export-2026-12-10.json'
    );
  });

  it('uses the UTC day for an instant written late in the day at another offset', () => {
    expect(personalDataExportFileName('2026-12-10T23:30:00.000-02:00')).toBe(
      'agro-data-export-2026-12-11.json'
    );
  });
});
