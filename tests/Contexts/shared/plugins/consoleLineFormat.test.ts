import { formatConsoleLine } from '../../../../src/Contexts/shared/plugins/consoleLineFormat.js';
import { LOCAL_CONSOLE_TEXT } from '../../../../src/Contexts/shared/plugins/telemetryFields.js';
import { buildWinstonEntry } from './__fixtures__/winstonEntries.js';

describe('console line format', () => {
  it('writes level, logger, time and message', () => {
    expect(formatConsoleLine(buildWinstonEntry())).toBe(
      '[info] bedsController - 2026-12-11T10:00:00.000Z : Something happened'
    );
  });

  it('appends each field after the message', () => {
    const line = formatConsoleLine(
      buildWinstonEntry({
        meta: { cell: 'u33dc', attempts: 3, failures: ['a', 'b'] }
      })
    );

    expect(line).toMatch(
      / : Something happened cell=u33dc attempts=3 failures=\["a","b"\]$/
    );
  });

  it('quotes a text field that holds spaces', () => {
    const line = formatConsoleLine(
      buildWinstonEntry({ meta: { reason: 'no longer due' } })
    );

    expect(line).toContain(' reason="no longer due"');
  });

  it('writes the error stack on the following lines', () => {
    const line = formatConsoleLine(
      buildWinstonEntry({
        level: 'error',
        meta: { error: 'Error: boom\n    at somewhere' },
        rawError: new Error('boom')
      })
    );

    expect(line.split('\n')).toEqual([
      '[error] bedsController - 2026-12-11T10:00:00.000Z : Something happened',
      'Error: boom',
      '    at somewhere'
    ]);
  });

  it('writes the console-only text on the following lines', () => {
    const line = formatConsoleLine({
      ...buildWinstonEntry(),
      [LOCAL_CONSOLE_TEXT]: 'to: ana@example.com\nactivate here'
    });

    expect(line.split('\n').slice(1)).toEqual([
      'to: ana@example.com',
      'activate here'
    ]);
  });

  it('leaves out export-only fields and fields without a value', () => {
    const line = formatConsoleLine(
      buildWinstonEntry({
        meta: { requestId: undefined },
        rawError: new Error('boom')
      })
    );

    expect(line).not.toContain('requestId');
    expect(line).not.toContain('boom');
  });
});
