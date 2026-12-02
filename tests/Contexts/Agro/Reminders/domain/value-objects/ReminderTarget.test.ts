import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { ReminderTarget } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderTarget.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

describe('ReminderTarget', () => {
  describe('bed', () => {
    it('should point at the bed only', () => {
      const bedId = randomBedId();

      const target = ReminderTarget.bed(bedId);

      expect(target.toPrimitives()).toEqual({ scope: 'bed', bedId });
    });
  });

  describe('crop', () => {
    it('should point at the crop and its bed', () => {
      const bedId = randomBedId();
      const cropId = randomPlantInstanceId();

      const target = ReminderTarget.crop(bedId, {
        id: cropId,
        bedId,
        growing: true
      });

      expect(target.toPrimitives()).toEqual({
        scope: 'instance',
        bedId,
        plantInstanceId: cropId
      });
    });

    it('should reject a crop that lives in another bed', () => {
      const errors = invalidArgumentErrorsOf(() =>
        ReminderTarget.crop(randomBedId(), {
          id: randomPlantInstanceId(),
          bedId: randomBedId(),
          growing: true
        })
      );

      expect(errors).toHaveProperty('plantInstanceId');
    });

    it('should reject a crop that no longer grows', () => {
      const bedId = randomBedId();

      const plan = () =>
        ReminderTarget.crop(bedId, {
          id: randomPlantInstanceId(),
          bedId,
          growing: false
        });

      expect(plan).toThrow(DomainConflictException);
    });
  });

  describe('fromPrimitives', () => {
    it('should rebuild a stored crop target without checking whether it grows', () => {
      const bedId = randomBedId();
      const plantInstanceId = randomPlantInstanceId();

      const target = ReminderTarget.fromPrimitives({
        scope: 'instance',
        bedId,
        plantInstanceId
      });

      expect(target.toPrimitives()).toEqual({
        scope: 'instance',
        bedId,
        plantInstanceId
      });
    });

    it('should reject a crop target without a crop', () => {
      const errors = invalidArgumentErrorsOf(() =>
        ReminderTarget.fromPrimitives({
          scope: 'instance',
          bedId: randomBedId()
        })
      );

      expect(errors).toHaveProperty('plantInstanceId');
    });

    it('should reject a bed target that names a crop', () => {
      const errors = invalidArgumentErrorsOf(() =>
        ReminderTarget.fromPrimitives({
          scope: 'bed',
          bedId: randomBedId(),
          plantInstanceId: randomPlantInstanceId()
        })
      );

      expect(errors).toHaveProperty('plantInstanceId');
    });
  });
});
