export const personalDataExportFileName = (exportedAt: string): string =>
  `agro-data-export-${new Date(exportedAt).toISOString().slice(0, 10)}.json`;
