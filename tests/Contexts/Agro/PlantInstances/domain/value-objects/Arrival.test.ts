import { Arrival } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/value-objects/index.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';

describe('Arrival', () => {
  it('reads an arrival day with a recorded sowing day', () => {
    const arrival = Arrival.fromPrimitives({ arrivedAt: '2026-05-12' });

    expect(arrival.arrivedAt.toString()).toBe('2026-05-12');
    expect(arrival.sownAtEstimated).toBe(false);
  });

  it('refuses a malformed arrival day on its own field', () => {
    const read = (): Arrival =>
      Arrival.fromPrimitives({ arrivedAt: '2026-13-01' });

    expect(read).toThrow(InvalidArgumentException);
    expect(domainErrorFields(read)).toEqual(['arrival.arrivedAt']);
  });

  it('serialises the estimated mark only when the sowing day is a guess', () => {
    const estimated = {
      arrivedAt: '2026-05-12',
      sownAtEstimated: true
    } as const;

    expect(Arrival.fromPrimitives(estimated).toPrimitives()).toStrictEqual(
      estimated
    );
    expect(
      Arrival.fromPrimitives({ arrivedAt: '2026-05-12' }).toPrimitives()
    ).toStrictEqual({ arrivedAt: '2026-05-12' });
  });

  it('loses the mark and keeps the day once the sowing day is known', () => {
    const arrival = Arrival.fromPrimitives({
      arrivedAt: '2026-05-12',
      sownAtEstimated: true
    });

    expect(arrival.withKnownSowingDay().toPrimitives()).toStrictEqual({
      arrivedAt: '2026-05-12'
    });
    expect(arrival.sownAtEstimated).toBe(true);
  });
});
