import { GreenhouseName } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/GreenhouseName.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';

describe('GreenhouseName', () => {
  it('trims the name and accepts 100 characters', () => {
    expect(new GreenhouseName(`  ${'a'.repeat(100)}  `).value).toHaveLength(
      100
    );
  });

  it.each(['', '   ', 'a'.repeat(101)])('rejects "%s"', (value) => {
    expect(() => new GreenhouseName(value)).toThrow(InvalidArgumentException);
  });
});
