import { isRecord } from '../../../../../shared/domain/utils/isRecord.js';
import {
  AMOUNT_UNITS,
  type AmountUnit,
  CONCENTRATION_UNITS,
  type ConcentrationUnit,
  type MeasuredQuantity
} from '../entities/types/CultivationLogDetails.js';
import { choiceAt, rejectField, rejectUnknownKeys } from './fieldChecks.js';

export const positiveQuantity = (value: unknown, path: string): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : rejectField(path, 'must be a finite number greater than 0');

const measuredQuantity = <TUnit extends string>(
  quantity: unknown,
  units: readonly TUnit[],
  path: string
): MeasuredQuantity<TUnit> => {
  if (!isRecord(quantity)) {
    return rejectField(path, 'must hold a value and its unit');
  }
  rejectUnknownKeys(quantity, ['value', 'unit'], path);

  return {
    value: positiveQuantity(quantity.value, `${path}.value`),
    unit: choiceAt(units, quantity.unit, `${path}.unit`)
  };
};

export const amountOf = (
  amount: unknown,
  path: string
): MeasuredQuantity<AmountUnit> => measuredQuantity(amount, AMOUNT_UNITS, path);

export const concentrationOf = (
  concentration: unknown,
  path: string
): MeasuredQuantity<ConcentrationUnit> =>
  measuredQuantity(concentration, CONCENTRATION_UNITS, path);
