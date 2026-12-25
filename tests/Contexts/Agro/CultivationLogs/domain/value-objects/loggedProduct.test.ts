import {
  PRODUCT_NAME_MAX_LENGTH,
  productOf
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/value-objects/loggedProduct.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';

const PATH = 'details.product';

describe('a logged product', () => {
  it('names a garden input of the catalog, trimmed', () => {
    expect(productOf({ gardenInputSlug: ' neem-oil ' }, PATH)).toEqual({
      gardenInputSlug: 'neem-oil'
    });
  });

  it('holds a free name, trimmed', () => {
    expect(productOf({ name: '  Nettle slurry ' }, PATH)).toEqual({
      name: 'Nettle slurry'
    });
  });

  it('accepts a name of the maximum length', () => {
    const name = 'a'.repeat(PRODUCT_NAME_MAX_LENGTH);

    expect(PRODUCT_NAME_MAX_LENGTH).toBe(120);
    expect(productOf({ name }, PATH)).toEqual({ name });
  });

  it.each([
    ['both forms', { gardenInputSlug: 'neem-oil', name: 'Neem' }, PATH],
    ['neither form', {}, PATH],
    ['a bare text', 'Neem', PATH],
    ['nothing', undefined, PATH],
    ['a blank name', { name: '  ' }, `${PATH}.name`],
    [
      'a name over the limit',
      { name: 'a'.repeat(PRODUCT_NAME_MAX_LENGTH + 1) },
      `${PATH}.name`
    ],
    ['a name that is not a text', { name: 7 }, `${PATH}.name`],
    ['a blank slug', { gardenInputSlug: ' ' }, `${PATH}.gardenInputSlug`],
    [
      'a field it does not define',
      { name: 'Neem', brand: 'Acme' },
      `${PATH}.brand`
    ]
  ])('refuses %s', (_label, product, field) => {
    expect(domainErrorFields(() => productOf(product, PATH))).toEqual([field]);
  });
});
