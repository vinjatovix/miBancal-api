import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { DomainForbiddenException } from '../../../../shared/domain/errors/index.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { GardenAuthor } from '../../../shared/domain/GardenAuthor.js';
import type { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';

export type DeletionAccess = 'open' | 'hidden' | 'forbidden';

export const deletionAccessOf = async (
  entry: CultivationLogEntry,
  { userId, username }: GardenAuthor,
  gardenAccess: GardenAccess
): Promise<DeletionAccess> => {
  if (entry.userId === userId) return 'open';

  const view = entry.seenFrom(await gardenAccess.reachOf(userId));
  if (view === null) return 'hidden';

  // Deleting a departure would also take the entry out of the log of a
  // garden that the editor cannot open. Nobody can write a handover down
  // again, so its author cannot take it from the owner either.
  return view.kind === 'departure' ||
    entry.type === 'handover' ||
    entry.recordedBy !== username
    ? 'forbidden'
    : 'open';
};

export const ensureDeletable = async (
  entry: CultivationLogEntry,
  person: GardenAuthor,
  gardenAccess: GardenAccess
): Promise<void> => {
  const access = await deletionAccessOf(entry, person, gardenAccess);

  ensureFound(
    access === 'hidden' ? null : entry,
    'CultivationLogEntry',
    entry.id
  );
  if (access === 'forbidden') {
    throw new DomainForbiddenException('You cannot delete this entry');
  }
};
