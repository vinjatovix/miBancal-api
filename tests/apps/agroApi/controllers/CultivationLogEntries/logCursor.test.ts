import {
  encodeLogCursor,
  type LogCursor,
  logCursorSchema
} from '../../../../../src/apps/agroApi/controllers/CultivationLogEntries/logCursor.js';
import { CultivationLogEntryMother } from '../../../../Contexts/Agro/CultivationLogs/domain/mothers/CultivationLogEntryMother.js';

const DAY = '2026-12-10';
const INSTANT = '2026-12-10T18:20:00.123Z';
const ID = '0193f1c2-7a10-7c3e-9a51-2f4b8d6e1a01';

const cursorAt = (
  direction: LogCursor['direction'],
  recordedAt = INSTANT
): LogCursor => ({
  ...CultivationLogEntryMother.forBed({
    id: ID,
    date: DAY,
    recordedAt: new Date(recordedAt)
  }).position,
  direction
});

const encodedJson = (value: unknown): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

const issuePathsOf = (text: unknown): PropertyKey[][] | undefined =>
  logCursorSchema.safeParse(text).error?.issues.map(({ path }) => path);

describe('log cursor', () => {
  it.each(['asc', 'desc'] as const)(
    'gives back the exact position and the %s direction it was made from',
    (direction) => {
      const cursor = cursorAt(direction);

      expect(logCursorSchema.parse(encodeLogCursor(cursor))).toEqual(cursor);
    }
  );

  it('holds the day, the instant, the id and the direction in that order', () => {
    expect(encodeLogCursor(cursorAt('desc'))).toBe(
      encodedJson([DAY, INSTANT, ID, 'desc'])
    );
  });

  it('accepts a well-formed cursor the server never sent', () => {
    const text = encodedJson(['2020-01-01', '2020-01-01T00:00:00Z', ID, 'asc']);

    expect(logCursorSchema.parse(text)).toMatchObject({ date: '2020-01-01' });
  });

  const valid = encodeLogCursor(cursorAt('desc'));
  const validButTooLong = Buffer.from(
    JSON.stringify([DAY, INSTANT, ID, 'desc']).padEnd(400)
  ).toString('base64url');

  it.each([
    ['an empty text', ''],
    ['a character outside the alphabet', `${valid}=`],
    ['a text that is not a cursor', 'not-a-cursor'],
    ['a text longer than the limit', validButTooLong],
    ['a text that does not encode back to itself', `${valid}A`],
    ['text that is not JSON', Buffer.from('[1,').toString('base64url')],
    ['an object', encodedJson({ date: DAY })],
    ['three elements', encodedJson([DAY, INSTANT, ID])],
    ['five elements', encodedJson([DAY, INSTANT, ID, 'asc', 1])],
    ['an impossible day', encodedJson(['2026-02-30', INSTANT, ID, 'asc'])],
    ['an instant that is a day', encodedJson([DAY, DAY, ID, 'asc'])],
    [
      'an instant that is not UTC',
      encodedJson([DAY, '2026-12-10T18:20:00.123+01:00', ID, 'asc'])
    ],
    ['an id that is not a UUID', encodedJson([DAY, INSTANT, 'nope', 'asc'])],
    ['an unknown direction', encodedJson([DAY, INSTANT, ID, 'up'])],
    ['a list of cursors', [valid]]
  ])('refuses %s as a whole', (_label, text) => {
    const paths = issuePathsOf(text);

    expect(paths).not.toHaveLength(0);
    expect(new Set(paths)).toEqual(new Set([[]]));
  });
});
