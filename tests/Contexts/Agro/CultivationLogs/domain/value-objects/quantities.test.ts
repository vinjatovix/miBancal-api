import {
  amountOf,
  concentrationOf,
  positiveQuantity
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/value-objects/quantities.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';

describe('logged quantities', () => {
  describe('a plain quantity', () => {
    it.each([0.1, 10, 1250.5])('accepts %d', (value) => {
      expect(positiveQuantity(value, 'details.amountLiters')).toBe(value);
    });

    it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, '10', null])(
      'refuses %p, naming its field',
      (value) => {
        expect(
          domainErrorFields(() => positiveQuantity(value, 'details.yieldGrams'))
        ).toEqual(['details.yieldGrams']);
      }
    );
  });

  describe.each([
    {
      quantity: 'an amount',
      parse: amountOf,
      path: 'details.amount',
      units: ['g', 'kg', 'ml', 'l'],
      foreignUnit: 'ml/l'
    },
    {
      quantity: 'a concentration',
      parse: concentrationOf,
      path: 'details.concentration',
      units: ['ml/l', 'g/l'],
      foreignUnit: 'g'
    }
  ])('$quantity', ({ parse, path, units, foreignUnit }) => {
    it('keeps its value with each of its units', () => {
      for (const unit of units) {
        expect(parse({ value: 2.5, unit }, path)).toEqual({ value: 2.5, unit });
      }
    });

    it.each([0, -3, Number.NaN, Number.POSITIVE_INFINITY, '5'])(
      'refuses the value %p',
      (value) => {
        expect(
          domainErrorFields(() => parse({ value, unit: units[0] }, path))
        ).toEqual([`${path}.value`]);
      }
    );

    it('refuses a value without its unit', () => {
      expect(domainErrorFields(() => parse({ value: 5 }, path))).toEqual([
        `${path}.unit`
      ]);
    });

    it('refuses a unit without its value', () => {
      expect(domainErrorFields(() => parse({ unit: units[0] }, path))).toEqual([
        `${path}.value`
      ]);
    });

    it('refuses a unit of another kind of quantity', () => {
      expect(
        domainErrorFields(() => parse({ value: 5, unit: foreignUnit }, path))
      ).toEqual([`${path}.unit`]);
    });

    it('refuses a bare number', () => {
      expect(domainErrorFields(() => parse(5, path))).toEqual([path]);
    });

    it('refuses a field it does not define', () => {
      expect(
        domainErrorFields(() =>
          parse({ value: 5, unit: units[0], per: 'plant' }, path)
        )
      ).toEqual([`${path}.per`]);
    });
  });
});
