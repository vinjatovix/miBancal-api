import { PassThrough } from 'node:stream';

import { createTerminal } from '../../../src/apps/recovery/terminal.js';

const buildHarness = () => {
  const input = new PassThrough();
  const output = new PassThrough();

  return { input, output, terminal: createTerminal({ input, output }) };
};

describe('terminal of the recovery commands', () => {
  it('gives the line that the owner types', async () => {
    const { input, output, terminal } = buildHarness();

    const answer = terminal.ask('Which one? ');
    input.write('that one\n');

    await expect(answer).resolves.toBe('that one');
    expect(String(output.read())).toContain('Which one? ');
  });

  it('gives no answer when the input ends', async () => {
    const { input, terminal } = buildHarness();

    const answer = terminal.ask('Which one? ');
    input.end();

    await expect(answer).resolves.toBeUndefined();
  });

  it('is interactive only with a real terminal', () => {
    const input = Object.assign(new PassThrough(), { isTTY: true });

    expect(buildHarness().terminal.isInteractive).toBe(false);
    expect(
      createTerminal({ input, output: new PassThrough() }).isInteractive
    ).toBe(true);
  });

  it('prints one line at a time', () => {
    const { output, terminal } = buildHarness();

    terminal.print('first');
    terminal.print('second');

    expect(String(output.read())).toBe('first\nsecond\n');
  });
});
