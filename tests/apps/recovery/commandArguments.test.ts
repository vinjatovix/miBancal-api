import {
  accountIds,
  assertNoArguments,
  loadArguments,
  restoreArguments
} from '../../../src/apps/recovery/commandArguments.js';

const COPY = 'agro-20261225T031500Z-1f2e3d4c.tar.gz.age';
const FIRST_ID = '0b8f7a52-5a55-4a3c-9f0e-1c2d3e4f5a6b';
const SECOND_ID = '6f9619ff-8b86-4d01-b42d-00cf4fc964ff';

describe('arguments of the recovery commands', () => {
  it.each([
    [[], { copyName: undefined, label: undefined }],
    [[COPY], { copyName: COPY, label: undefined }],
    [['--as', 'old'], { copyName: undefined, label: 'old' }],
    [[COPY, '--as', 'old'], { copyName: COPY, label: 'old' }],
    [['--as', 'old', COPY], { copyName: COPY, label: 'old' }]
  ])('a restore reads %j', (args, expected) => {
    expect(restoreArguments(args)).toEqual(expected);
  });

  it.each([[[COPY, 'other']], [['--as']], [['--label', 'old']], [['--force']]])(
    'a restore refuses %j',
    (args) => {
      expect(() => restoreArguments(args)).toThrow(/backup:restore/);
    }
  );

  it('a load takes at most the name of one copy', () => {
    expect(loadArguments([])).toBeUndefined();
    expect(loadArguments([COPY])).toBe(COPY);
    expect(() => loadArguments([COPY, COPY])).toThrow(/recovery:load/);
    expect(() => loadArguments(['--as'])).toThrow(/recovery:load/);
  });

  it('the deletion of the restored data takes none', () => {
    expect(() => assertNoArguments([])).not.toThrow();
    expect(() => assertNoArguments(['old'])).toThrow(/delete-restored/);
  });

  it('gives each account id once', () => {
    expect(
      accountIds([FIRST_ID, ` ${SECOND_ID}`, FIRST_ID.toUpperCase()])
    ).toEqual([FIRST_ID, SECOND_ID]);
  });

  it('refuses every id when one is not valid, and names that one', () => {
    expect(() => accountIds([FIRST_ID, 'grower'])).toThrow(/: grower$/);
  });

  it('refuses an empty list of ids', () => {
    expect(() => accountIds([])).toThrow(/at least one/);
  });
});
