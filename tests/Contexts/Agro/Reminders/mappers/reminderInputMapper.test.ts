import { randomBedId } from '../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomPlantInstanceId } from '../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import type { CreateReminderInput } from '../../../../../src/Contexts/Agro/Reminders/application/useCases/interfaces/CreateReminderInput.js';
import { randomReminderId } from '../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { reminderInputMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderInputMapper.js';
import { randomUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { invalidArgumentErrorsOf } from '../../../shared/fixtures/invalidArgumentErrorsOf.js';

const bedId = randomBedId();

const createInput = (
  overrides: Partial<CreateReminderInput> = {}
): CreateReminderInput => ({
  id: randomReminderId(),
  userId: randomUserId(),
  scope: 'bed',
  bedId,
  type: 'watering',
  scheduledDate: '2026-12-05',
  ...overrides
});

describe('reminderInputMapper', () => {
  describe('toPlannedReminder', () => {
    it('should target the bed for a bed reminder', () => {
      const planned = reminderInputMapper.toPlannedReminder(createInput(), [
        { id: randomPlantInstanceId(), bedId, growing: true }
      ]);

      expect(planned.target.toPrimitives()).toEqual({ scope: 'bed', bedId });
    });

    it('should target the crops in the order sent for a crop reminder', () => {
      const ids = [randomPlantInstanceId(), randomPlantInstanceId()];

      const planned = reminderInputMapper.toPlannedReminder(
        createInput({ scope: 'crops', plantInstanceIds: ids }),
        [...ids].reverse().map((id) => ({ id, bedId, growing: true }))
      );

      expect(planned.target.toPrimitives()).toEqual({
        scope: 'crops',
        bedId,
        plantInstanceIds: ids
      });
    });

    it('should build the anomaly link when a slug is sent', () => {
      const planned = reminderInputMapper.toPlannedReminder(
        createInput({ type: 'treatment', anomalySlug: ' aphid ' }),
        []
      );

      expect(planned.anomalySlug?.value).toBe('aphid');
    });

    it('should leave the anomaly link out when no slug is sent', () => {
      const planned = reminderInputMapper.toPlannedReminder(createInput(), []);

      expect(planned).not.toHaveProperty('anomalySlug');
    });

    it('should require the crops for a crop reminder', () => {
      const errors = invalidArgumentErrorsOf(() =>
        reminderInputMapper.toPlannedReminder(
          createInput({ scope: 'crops' }),
          []
        )
      );

      expect(errors).toEqual({
        plantInstanceIds: 'must hold at least one crop'
      });
    });

    it('should reject a day that does not exist', () => {
      const errors = invalidArgumentErrorsOf(() =>
        reminderInputMapper.toPlannedReminder(
          createInput({ scheduledDate: '2026-02-30' }),
          []
        )
      );

      expect(errors).toHaveProperty('scheduledDate');
    });
  });

  describe('toChanges', () => {
    it('should carry only the fields that were sent', () => {
      const changes = reminderInputMapper.toChanges({
        id: randomReminderId(),
        userId: randomUserId(),
        type: 'harvest'
      });

      expect(changes).toEqual({ type: 'harvest' });
    });

    it('should turn null reason and notes into removals', () => {
      const changes = reminderInputMapper.toChanges({
        id: randomReminderId(),
        userId: randomUserId(),
        dismissedReason: null,
        notes: null
      });

      expect(changes).toEqual({ dismissedReason: null, notes: null });
    });

    it('should build the due day, reason and notes from text', () => {
      const changes = reminderInputMapper.toChanges({
        id: randomReminderId(),
        userId: randomUserId(),
        status: 'dismissed',
        dismissedReason: ' rain ',
        scheduledDate: '2026-12-24',
        notes: ' later '
      });

      expect(changes.status).toBe('dismissed');
      expect(changes.dismissedReason?.value).toBe('rain');
      expect(changes.scheduledDate?.toString()).toBe('2026-12-24');
      expect(changes.notes?.value).toBe('later');
    });
  });
});
