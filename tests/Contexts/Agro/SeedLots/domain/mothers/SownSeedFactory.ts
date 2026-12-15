import type {
  SownSeed,
  SownSeedEndReason
} from '../../../../../../src/Contexts/Agro/SeedLots/domain/germination/index.js';
import { random } from '../../../../shared/fixtures/random.js';

export class SownSeedFactory {
  static readonly BED_ID = '9a1e4b2c-7d3f-4e5a-8b6c-1d2e3f4a5b6c';
  static readonly SOWN_AT = '2026-03-01';

  static create(overrides: Partial<SownSeed> = {}): SownSeed {
    return {
      id: random.uuid(),
      sowingBedId: SownSeedFactory.BED_ID,
      sownAt: SownSeedFactory.SOWN_AT,
      removed: false,
      seeded: true,
      ...overrides
    };
  }

  static germinated(overrides: Partial<SownSeed> = {}): SownSeed {
    return this.create({
      germinatedAt: '2026-03-09',
      seeded: false,
      ...overrides
    });
  }

  static removedAs(
    endReason: SownSeedEndReason,
    overrides: Partial<SownSeed> = {}
  ): SownSeed {
    return this.create({ removed: true, endReason, ...overrides });
  }

  static pending(overrides: Partial<SownSeed> = {}): SownSeed {
    return this.create(overrides);
  }

  static many(count: number, build: () => SownSeed): SownSeed[] {
    return Array.from({ length: count }, build);
  }
}
