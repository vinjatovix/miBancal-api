import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';

export const BED_SHAPE_KINDS = ['rectangle', 'circle'] as const;

export type BedShape = { kind: 'rectangle' } | { kind: 'circle' };

export const RECTANGLE_SHAPE: BedShape = { kind: 'rectangle' };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const assertBedShape = (value: unknown): BedShape => {
  const kind = isRecord(value) ? value['kind'] : undefined;
  if (typeof kind !== 'string') {
    throw new InvalidArgumentException('shape.kind is required', {
      'shape.kind': 'is required'
    });
  }
  return { kind: requireOneOf(BED_SHAPE_KINDS, kind, 'shape.kind') };
};

export const assertShapeFitsSize = (
  shape: BedShape,
  width: number,
  height: number
): void => {
  if (shape.kind === 'circle' && width !== height) {
    throw new InvalidArgumentException(
      'A round bed needs equal width and height',
      { shape: 'circle needs width equal to height' }
    );
  }
};
