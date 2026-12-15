import { BED_NAME_MAX_LENGTH } from '../../../../../../src/Contexts/Agro/Beds/domain/BedName.js';
import { bedCopyNames } from '../../../../../../src/Contexts/Agro/Beds/domain/services/bedCopyNames.js';

describe('bedCopyNames', () => {
  it('generates sequential copy names starting from 2 when no names are taken', () => {
    const names = bedCopyNames('Maceta', [], 3);

    expect(names).toEqual(['Maceta 2', 'Maceta 3', 'Maceta 4']);
  });

  it('fills available gaps in request order when intermediate numbers are taken', () => {
    const names = bedCopyNames('Maceta', ['Maceta 2', 'Maceta 4'], 3);

    expect(names).toEqual(['Maceta 3', 'Maceta 5', 'Maceta 6']);
  });

  it.each([['maceta 2'], ['Macéta 2']])(
    'treats %s as occupying number 2 regardless of case or accents',
    (takenName) => {
      const names = bedCopyNames('Maceta', [takenName], 2);

      expect(names).toEqual(['Maceta 3', 'Maceta 4']);
    }
  );

  it.each([[' Maceta 2 '], ['  Maceta 2']])(
    'treats %j as occupying number 2 regardless of outer whitespace',
    (takenName) => {
      const names = bedCopyNames('Maceta', [takenName], 2);

      expect(names).toEqual(['Maceta 3', 'Maceta 4']);
    }
  );

  it('does not treat "ñ" as equal to "n"', () => {
    const names = bedCopyNames('pequeno', ['pequeño 2'], 1);

    expect(names).toEqual(['pequeno 2']);
  });

  it('distinguishes names by internal whitespace count', () => {
    const names = bedCopyNames('Maceta', ['Maceta  2'], 1);

    expect(names).toEqual(['Maceta 2']);
  });

  it('appends the copy number to names that already end with a number', () => {
    const names = bedCopyNames('Maceta 2', [], 1);

    expect(names).toEqual(['Maceta 2 2']);
  });

  it('shortens a 200-character base name so the full candidate fits within BED_NAME_MAX_LENGTH without trailing spaces', () => {
    const longBase = 'A'.repeat(BED_NAME_MAX_LENGTH);

    const [first] = bedCopyNames(longBase, [], 1);

    expect(first).toBeDefined();
    expect(first?.length).toBeLessThanOrEqual(BED_NAME_MAX_LENGTH);
    expect(first).toBe(`${'A'.repeat(BED_NAME_MAX_LENGTH - 2)} 2`);
  });

  it('does not split a UTF-16 surrogate pair when shortening at the boundary', () => {
    const tomatoEmoji = '🍅';
    const prefix = 'A'.repeat(BED_NAME_MAX_LENGTH - 3);
    const baseWithEmojiAtBoundary = `${prefix}${tomatoEmoji}X`;

    const [first] = bedCopyNames(baseWithEmojiAtBoundary, [], 1);

    expect(first).toBeDefined();
    expect(first?.length).toBeLessThanOrEqual(BED_NAME_MAX_LENGTH);
    expect(first).not.toContain('\uD83C');
    expect(first).toBe(`${prefix} 2`);
  });
});
