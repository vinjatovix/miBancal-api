import type {
  CopyBedInput,
  CopyBedRequestedCopy
} from '../../../../../../src/Contexts/Agro/Beds/application/useCases/interfaces/CopyBedInput.js';
import { random } from '../../../../shared/fixtures/random.js';

export class CopyBedInputMother {
  static create(overrides: Partial<CopyBedInput> = {}): CopyBedInput {
    return {
      bedId: random.uuid(),
      includeCrops: false,
      copies: [
        { id: random.uuid(), position: { x: 100, y: 0 } },
        { id: random.uuid(), position: { x: 200, y: 0 } },
        { id: random.uuid(), position: { x: 300, y: 0 } }
      ],
      ...overrides
    };
  }

  static withIncludeCrops(
    includeCrops: boolean,
    overrides: Partial<CopyBedInput> = {}
  ): CopyBedInput {
    return this.create({
      includeCrops,
      ...overrides
    });
  }

  static withNCopies(
    count: number,
    overrides: Partial<CopyBedInput> = {}
  ): CopyBedInput {
    const copies: CopyBedRequestedCopy[] = Array.from(
      { length: count },
      (_, index) => ({
        id: random.uuid(),
        position: { x: (index + 1) * 100, y: 0 }
      })
    );

    return this.create({
      copies,
      ...overrides
    });
  }

  static withPositions(
    positions: Array<{ x: number; y: number }>,
    overrides: Partial<CopyBedInput> = {}
  ): CopyBedInput {
    const copies: CopyBedRequestedCopy[] = positions.map((position) => ({
      id: random.uuid(),
      position
    }));

    return this.create({
      copies,
      ...overrides
    });
  }
}
