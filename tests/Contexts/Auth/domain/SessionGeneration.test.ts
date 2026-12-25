import { randomUserSessionId } from '../../../../src/Contexts/Auth/domain/UserSessionId.js';
import { SessionGeneration } from '../../../../src/Contexts/Auth/domain/value-objects/index.js';
import { InvalidArgumentException } from '../../../../src/Contexts/shared/domain/errors/index.js';

const sessionOf = (generation: number, id = randomUserSessionId()) => ({
  id,
  generation
});

describe('SessionGeneration', () => {
  it('starts at 0, which has no stored value', () => {
    const initial = SessionGeneration.initial();

    expect(initial.number).toBe(0);
    expect(initial.toPrimitives()).toBeUndefined();
    expect(initial.admits(sessionOf(0))).toBe(true);
  });

  it('admits only the sessions of its own number', () => {
    const generation = SessionGeneration.fromPrimitives({ number: 2 });

    expect(generation.admits(sessionOf(2))).toBe(true);
    expect(generation.admits(sessionOf(1))).toBe(false);
    expect(generation.admits(sessionOf(3))).toBe(false);
  });

  it('closes the earlier sessions but the exempt one', () => {
    const exempt = sessionOf(0);
    const next = SessionGeneration.initial().next(exempt.id);

    expect(next.toPrimitives()).toEqual({
      number: 1,
      exemptSessionId: exempt.id
    });
    expect(next.admits(exempt)).toBe(true);
    expect(next.admits(sessionOf(0))).toBe(false);
  });

  it('ends the exemption with the next closing', () => {
    const exempt = sessionOf(0);
    const later = SessionGeneration.initial().next(exempt.id).next();

    expect(later.toPrimitives()).toEqual({ number: 2 });
    expect(later.admits(exempt)).toBe(false);
  });

  it('is rebuilt equal from its primitives', () => {
    const primitives = { number: 3, exemptSessionId: randomUserSessionId() };

    expect(SessionGeneration.fromPrimitives(primitives).toPrimitives()).toEqual(
      primitives
    );
  });

  it.each([0, -1, 1.5, Number.NaN])(
    'refuses the stored number %p',
    (number) => {
      expect(() => SessionGeneration.fromPrimitives({ number })).toThrow(
        InvalidArgumentException
      );
    }
  );

  it('refuses an exempt session that is not an id', () => {
    expect(() =>
      SessionGeneration.fromPrimitives({ number: 1, exemptSessionId: 'one' })
    ).toThrow(InvalidArgumentException);
  });
});
