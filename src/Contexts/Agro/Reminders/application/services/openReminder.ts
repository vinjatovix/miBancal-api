import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';

export type OpenReminderDependencies = {
  reminderRepository: ReminderRepository;
  gardenAccess: GardenAccess;
};

const sharesTheBedOf = async (
  { userId: ownerId, target }: Reminder,
  userId: string,
  gardenAccess: GardenAccess
): Promise<boolean> => {
  const beds = await gardenAccess.openBeds([target.bedId], userId);

  return beds.some((bed) => bed.ownerId === ownerId);
};

/**
 * Whoever plans it, a reminder is as open as its bed. The owner keeps those of
 * their deleted beds, and nobody else learns which bed a refused one is for.
 */
export const openReminder = async (
  { reminderRepository, gardenAccess }: OpenReminderDependencies,
  id: string,
  userId: string
): Promise<Reminder> => {
  const reminder = ensureFound(
    await reminderRepository.findOfAnyOwnerById(id),
    'Reminder',
    id
  );
  const isOpen =
    reminder.userId === userId ||
    (await sharesTheBedOf(reminder, userId, gardenAccess));

  return ensureFound(isOpen ? reminder : null, 'Reminder', id);
};
