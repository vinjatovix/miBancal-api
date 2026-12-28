import {
  CropEndReason,
  isPresenceEnd,
  REMOVAL_REASONS,
  STAY_END_REASONS
} from '../../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';

describe('CropEndReason', () => {
  it.each([
    CropEndReason.MISTAKE,
    CropEndReason.NOT_GERMINATED,
    CropEndReason.THINNED
  ])('treats %s as ending only the presence of the crop', (reason) => {
    expect(isPresenceEnd(reason)).toBe(true);
  });

  it.each([
    CropEndReason.HARVESTED,
    CropEndReason.DEAD,
    CropEndReason.HANDED_OVER,
    undefined
  ])('treats %s as not a presence-only end', (reason) => {
    expect(isPresenceEnd(reason)).toBe(false);
  });

  it('lets a stay end with every end reason or a transplant', () => {
    expect(STAY_END_REASONS).toEqual([
      'harvested',
      'dead',
      'mistake',
      'not_germinated',
      'thinned',
      'handed_over',
      'transplanted'
    ]);
  });

  it('lets a person remove a crop for every reason except a handover', () => {
    expect(REMOVAL_REASONS).toEqual([
      'harvested',
      'dead',
      'mistake',
      'not_germinated',
      'thinned'
    ]);
  });
});
