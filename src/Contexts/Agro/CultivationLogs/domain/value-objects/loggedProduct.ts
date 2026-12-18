import { boundedText } from '../../../../../shared/domain/utils/boundedText.js';
import { isRecord } from '../../../../../shared/domain/utils/isRecord.js';
import type { LoggedProductPrimitives } from '../entities/types/CultivationLogDetails.js';
import {
  rejectField,
  rejectUnknownKeys,
  slugAt,
  textAt
} from './fieldChecks.js';

export const PRODUCT_NAME_MAX_LENGTH = 120;

export const productOf = (
  product: unknown,
  path: string
): LoggedProductPrimitives => {
  if (!isRecord(product)) {
    return rejectField(path, 'must name a garden input or a product');
  }
  rejectUnknownKeys(product, ['gardenInputSlug', 'name'], path);

  const { gardenInputSlug, name } = product;
  if ((gardenInputSlug === undefined) === (name === undefined)) {
    return rejectField(path, 'must hold exactly one of gardenInputSlug, name');
  }

  return gardenInputSlug === undefined
    ? {
        name: boundedText(
          textAt(name, `${path}.name`),
          `${path}.name`,
          PRODUCT_NAME_MAX_LENGTH
        )
      }
    : { gardenInputSlug: slugAt(gardenInputSlug, `${path}.gardenInputSlug`) };
};
