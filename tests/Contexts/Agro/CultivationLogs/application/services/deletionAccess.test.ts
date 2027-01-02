import {
  deletionAccessOf,
  ensureDeletable
} from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/deletionAccess.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

describe('deletionAccessOf', () => {
  let garden: SharedGarden;

  beforeEach(() => {
    garden = new SharedGarden();
  });

  const personOf = ({ id: userId, username }: UserSessionInfo) => ({
    userId,
    username
  });

  const accessOf = (person: UserSessionInfo, entry: CultivationLogEntry) =>
    deletionAccessOf(entry, personOf(person), garden.gardenAccess);

  const ensureFor = (person: UserSessionInfo, entry: CultivationLogEntry) =>
    ensureDeletable(entry, personOf(person), garden.gardenAccess);

  const sharedWorkBy = (recordedBy: string): CultivationLogEntry =>
    CultivationLogEntryMother.forBed({
      userId: garden.owner.id,
      locationId: garden.shared.id,
      recordedBy
    });

  it('is open to the owner, whoever recorded the entry', async () => {
    const entry = sharedWorkBy(garden.editor.username);

    expect(await accessOf(garden.owner, entry)).toBe('open');
    await expect(ensureFor(garden.owner, entry)).resolves.toBeUndefined();
  });

  it('is open to an editor for an entry that they recorded', async () => {
    const entry = sharedWorkBy(garden.editor.username);

    expect(await accessOf(garden.editor, entry)).toBe('open');
    await expect(ensureFor(garden.editor, entry)).resolves.toBeUndefined();
  });

  it('is forbidden to an editor for the entry of someone else', async () => {
    const entry = sharedWorkBy('another-editor');

    expect(await accessOf(garden.editor, entry)).toBe('forbidden');
    await expect(ensureFor(garden.editor, entry)).rejects.toBeInstanceOf(
      DomainForbiddenException
    );
  });

  it('is forbidden to an editor for a handover, also when they recorded it', async () => {
    const entry = CultivationLogEntryMother.handover('arrival', {
      userId: garden.owner.id,
      locationId: garden.shared.id,
      recordedBy: garden.editor.username
    });

    expect(await accessOf(garden.editor, entry)).toBe('forbidden');
  });

  it('is forbidden to an editor who sees only the departure of the crop', async () => {
    const entry = CultivationLogEntryMother.betweenLocations({
      userId: garden.owner.id,
      locationId: garden.unshared.id,
      originLocationId: garden.shared.id,
      recordedBy: garden.editor.username
    });

    expect(await accessOf(garden.editor, entry)).toBe('forbidden');
  });

  it('is hidden from a stranger and from an author who lost the access', async () => {
    const entry = sharedWorkBy(garden.editor.username);
    await garden.endAccess();

    for (const person of [garden.stranger, garden.editor]) {
      expect(await accessOf(person, entry)).toBe('hidden');
      await expect(ensureFor(person, entry)).rejects.toBeInstanceOf(
        DomainNotFoundException
      );
    }
  });
});
