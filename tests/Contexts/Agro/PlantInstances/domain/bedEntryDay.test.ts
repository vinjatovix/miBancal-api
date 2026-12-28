import { bedEntryDayOf } from '../../../../../src/Contexts/Agro/PlantInstances/domain/bedEntryDay.js';

describe('bedEntryDayOf', () => {
  it.each([
    {
      case: 'the sowing day of a crop sown in place',
      days: { sownAt: '2026-03-10' },
      entryDay: '2026-03-10'
    },
    {
      case: 'the planting day of a bought seedling',
      days: { sownAt: '2026-03-01', boughtSeedlingPlantedAt: '2026-04-02' },
      entryDay: '2026-04-02'
    },
    {
      case: 'the transplant day of a transplanted bought seedling',
      days: {
        sownAt: '2026-03-01',
        boughtSeedlingPlantedAt: '2026-04-02',
        transplantedAt: '2026-05-20'
      },
      entryDay: '2026-05-20'
    },
    {
      case: 'the transplant day of a transplanted crop sown in place',
      days: { sownAt: '2026-03-10', transplantedAt: '2026-05-20' },
      entryDay: '2026-05-20'
    },
    {
      case: 'the arrival day of a crop from another owner',
      days: { sownAt: '2026-03-01', arrivedAt: '2026-05-12' },
      entryDay: '2026-05-12'
    },
    {
      case: 'the transplant day of a transplanted crop from another owner',
      days: {
        sownAt: '2026-03-01',
        arrivedAt: '2026-05-12',
        transplantedAt: '2026-05-20'
      },
      entryDay: '2026-05-20'
    }
  ])('is $case', ({ days, entryDay }) => {
    expect(bedEntryDayOf(days)).toBe(entryDay);
  });
});
