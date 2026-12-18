import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';

export type GreenhouseShape = { kind: 'rectangle' };

export const assertGreenhouseShape = (shape?: {
  readonly kind: string;
}): GreenhouseShape => {
  if (shape !== undefined && shape.kind !== 'rectangle') {
    throw new InvalidArgumentException('Greenhouse shape is not supported', {
      'shape.kind': 'must be rectangle'
    });
  }

  return { kind: 'rectangle' };
};
