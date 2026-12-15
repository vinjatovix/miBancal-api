export type ArchiveWork = 'newDays' | 'firstYear' | 'recapture' | 'extension';

export const ARCHIVE_WORK_PRIORITY: ReadonlyArray<ArchiveWork> = [
  'newDays',
  'firstYear',
  'recapture',
  'extension'
];

export type ArchiveMeasurements = 'agronomic' | 'base';

export type ArchiveChunk = {
  readonly work: ArchiveWork;
  readonly from: string;
  readonly to: string;
  readonly measurements: ArchiveMeasurements;
};

export const measurementsFor = (work: ArchiveWork): ArchiveMeasurements =>
  work === 'extension' ? 'base' : 'agronomic';

export const archiveChunk = (
  work: ArchiveWork,
  from: string,
  to: string,
  measurements: ArchiveMeasurements = measurementsFor(work)
): ArchiveChunk => ({ work, from, to, measurements });
