import {
  CopyName,
  InvalidCopyNameException
} from '../../../../src/Contexts/Backups/domain/index.js';

const NAME = 'agro-20261225T031500Z-1f2e3d4c.tar.gz.age';

describe('CopyName', () => {
  it('shows the date and time in UTC and the random part', () => {
    const name = CopyName.create(
      new Date('2026-12-25T03:15:00.789Z'),
      '1f2e3d4c'
    );

    expect(name.value).toBe(NAME);
  });

  it.each(['', '1f2e3d4', '1F2E3D4C', '1f2e3d4cc', '../../..'])(
    'refuses the random part "%s"',
    (randomPart) => {
      expect(() => CopyName.create(new Date(), randomPart)).toThrow(
        InvalidCopyNameException
      );
    }
  );

  it('gives the date of a name', () => {
    expect(CopyName.parse(NAME)?.createdAt).toEqual(
      new Date('2026-12-25T03:15:00.000Z')
    );
  });

  it.each([
    'notes.txt',
    'agro-20261225T031500Z-1f2e3d4c.tar.gz',
    'agro-20261325T031500Z-1f2e3d4c.tar.gz.age',
    'agro-20260231T031500Z-1f2e3d4c.tar.gz.age',
    `folder/${NAME}`,
    `${NAME}\n`
  ])('does not recognise "%s"', (text) => {
    expect(CopyName.parse(text)).toBeUndefined();
  });

  it('chooses the most recent name of an unordered list and ignores the others', () => {
    const latest = CopyName.mostRecent([
      'agro-20261224T031500Z-ffffffff.tar.gz.age',
      NAME,
      'zzz.txt',
      'agro-20261225T031459Z-ffffffff.tar.gz.age'
    ]);

    expect(latest?.value).toBe(NAME);
  });

  it('chooses the last name in order between two copies of the same second', () => {
    const later = 'agro-20261225T031500Z-1f2e3d4d.tar.gz.age';

    expect(CopyName.mostRecent([later, NAME])?.value).toBe(later);
  });

  it('chooses nothing when no name is of a copy', () => {
    expect(CopyName.mostRecent(['zzz.txt'])).toBeUndefined();
  });
});
