import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { DomainForbiddenException } from '../../../../shared/domain/errors/index.js';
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
 * Whoever plans it, a reminder is read by whoever opens its bed. Changing a
 * finished one asks for more: see `ensureChangeable`. The owner keeps those of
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

/**
 * Finished work stays in the bed where it was done, also when its crops leave.
 * An editor changes it only while they can open the place of every crop, and
 * the refusal does not say which one is out of their reach.
 */
export const ensureChangeable = async (
  reminder: Reminder,
  userId: string,
  gardenAccess: GardenAccess
): Promise<void> => {
  const { userId: ownerId, target } = reminder;
  const cropIds = target.plantInstanceIds ?? [];
  if (ownerId === userId || reminder.isPending() || cropIds.length === 0) {
    return;
  }

  const open = await gardenAccess.cropsInOpenPlaces(cropIds, ownerId, userId);
  if (!cropIds.every((id) => open.has(id))) {
    throw new DomainForbiddenException('You cannot change this reminder');
  }
};

export const openReminderToChange = async (
  dependencies: OpenReminderDependencies,
  id: string,
  userId: string
): Promise<Reminder> => {
  const reminder = await openReminder(dependencies, id, userId);
  await ensureChangeable(reminder, userId, dependencies.gardenAccess);

  return reminder;
};
