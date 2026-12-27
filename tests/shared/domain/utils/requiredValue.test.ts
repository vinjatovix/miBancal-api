import { InvalidArgumentException } from '../../../../src/Contexts/shared/domain/errors/index.js';
import { requiredValue } from '../../../../src/shared/domain/utils/requiredValue.js';

describe('requiredValue', () => {
  it.each([undefined, null])('should reject %p naming its path', (value) => {
    const read = (): unknown =>
      requiredValue(value, 'knowledge.rootSystem.type');

    expect(read).toThrow(InvalidArgumentException);
    expect(read).toThrow(/knowledge\.rootSystem\.type/);
  });

  it.each([[0], [false], [''], ['fibrous'], [{ min: 1, max: 2 }]])(
    'should return %p unchanged',
    (value) => {
      expect(requiredValue(value, 'knowledge.rootSystem.type')).toBe(value);
    }
  );
});
