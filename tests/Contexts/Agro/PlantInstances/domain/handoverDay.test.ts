import {
  HANDOVER_DAY_FIELD,
  parseHandoverDay
} from '../../../../../src/Contexts/Agro/PlantInstances/domain/handoverDay.js';
import { domainErrorFields } from '../../../../shared/domain/errors/domainErrorFields.js';

const NOW = new Date('2026-05-20T10:00:00.000Z');

describe('parseHandoverDay', () => {
  it.each([
    ['a past day', '2026-05-12'],
    ['the day that has only started in the furthest time zone', '2026-05-21']
  ])('accepts %s', (_case, value) => {
    expect(parseHandoverDay(value, NOW).toString()).toBe(value);
  });

  it.each([
    ['the first day that has not started anywhere', '2026-05-22'],
    ['a day that does not exist', '2026-02-30']
  ])('refuses %s on its own field', (_case, value) => {
    expect(domainErrorFields(() => parseHandoverDay(value, NOW))).toEqual([
      HANDOVER_DAY_FIELD
    ]);
  });
});
