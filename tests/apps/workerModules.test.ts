import { execFile } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

jest.setTimeout(60_000);

const run = promisify(execFile);

const loadInNode = async (module: string): Promise<string> => {
  const url = pathToFileURL(path.resolve(process.cwd(), module)).href;
  const { stdout } = await run(process.execPath, [
    '--import',
    'tsx',
    '--input-type=module',
    '--eval',
    `await import('${url}'); console.log('loaded');`
  ]);

  return stdout.trim();
};

// Jest compiles to CommonJS, so it accepts a named import that Node refuses.
describe('modules of the workers in Node', () => {
  it.each(['outboxWorker', 'consumerWorker', 'weatherWorker'])(
    'loads the container of the %s',
    async (worker) => {
      await expect(loadInNode(`src/apps/${worker}/container.ts`)).resolves.toBe(
        'loaded'
      );
    }
  );
});
