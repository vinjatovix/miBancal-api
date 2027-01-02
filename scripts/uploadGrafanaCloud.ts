import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  DASHBOARDS_DIRECTORY,
  runUpload,
  type UploadFetch
} from './grafanaCloudUpload.js';

const listDashboardFiles = async (): Promise<string[]> =>
  (await readdir(DASHBOARDS_DIRECTORY))
    .filter((file) => file.endsWith('.json'))
    .toSorted((a, b) => a.localeCompare(b))
    .map((file) => path.posix.join(DASHBOARDS_DIRECTORY, file));

const nodeFetch: UploadFetch = (url, init) => fetch(url, init);

// Entry point kept apart from `grafanaCloudUpload.ts`, so a test can import
// that module without uploading anything.
process.exitCode = await runUpload({
  fetch: nodeFetch,
  env: process.env,
  readFile: (file) => readFile(file, 'utf8'),
  listDashboardFiles,
  print: (line) => {
    console.log(line);
  }
});
