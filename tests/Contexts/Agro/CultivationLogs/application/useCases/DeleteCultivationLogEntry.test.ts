import { DeleteCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

describe('DeleteCultivationLogEntry', () => {
  let garden: SharedGarden;
  let repository: CultivationLogEntryRepositoryMock;
  let useCase: DeleteCultivationLogEntry;

  beforeEach(() => {
    garden = new SharedGarden();
    repository = new CultivationLogEntryRepositoryMock();
    useCase = new DeleteCultivationLogEntry({
      cultivationLogEntryRepository: repository,
      gardenAccess: garden.gardenAccess
    });
  });

  const stored = (entry: CultivationLogEntry): CultivationLogEntry => {
    repository.addToStorage(entry);
    return entry;
  };

  const sharedWorkBy = (recordedBy: string): CultivationLogEntry =>
    stored(
      CultivationLogEntryMother.forBed({
        userId: garden.owner.id,
        locationId: garden.shared.id,
        recordedBy
      })
    );

  const deleteAs = (
    { id: userId, username }: UserSessionInfo,
    id: string
  ): Promise<void> => useCase.execute({ id, userId, username });

  it('lets the owner delete any entry of the garden', async () => {
    const own = sharedWorkBy(garden.owner.username);
    const ofTheEditor = sharedWorkBy(garden.editor.username);

    await deleteAs(garden.owner, own.id);
    await deleteAs(garden.owner, ofTheEditor.id);

    expect(repository.stored()).toEqual([]);
  });

  it('lets an editor delete an entry that they recorded', async () => {
    await deleteAs(garden.editor, sharedWorkBy(garden.editor.username).id);

    expect(repository.stored()).toEqual([]);
  });

  it('refuses an editor the entry of someone else without naming its author', async () => {
    const entry = sharedWorkBy('another-editor');

    const refusal = deleteAs(garden.editor, entry.id);

    await expect(refusal).rejects.toBeInstanceOf(DomainForbiddenException);
    await expect(refusal).rejects.not.toHaveProperty(
      'message',
      expect.stringContaining('another-editor')
    );
    expect(repository.stored()).toEqual([entry]);
  });

  it('refuses an editor an entry without author', async () => {
    const { recordedBy: _author, ...old } = sharedWorkBy('x').toPrimitives();
    const entry = stored(CultivationLogEntry.fromPrimitives(old));

    await expect(deleteAs(garden.editor, entry.id)).rejects.toBeInstanceOf(
      DomainForbiddenException
    );
    expect(repository.stored()).toEqual([entry]);
  });

  it('refuses an editor the departure of a crop, also when they recorded it', async () => {
    const entry = stored(
      CultivationLogEntryMother.betweenLocations({
        userId: garden.owner.id,
        locationId: garden.unshared.id,
        originLocationId: garden.shared.id,
        recordedBy: garden.editor.username
      })
    );

    await expect(deleteAs(garden.editor, entry.id)).rejects.toBeInstanceOf(
      DomainForbiddenException
    );
    expect(repository.stored()).toEqual([entry]);
  });

  describe.each(['arrival', 'departure'] as const)(
    'the %s of a handover',
    (direction) => {
      const handoverBy = (recordedBy: string): CultivationLogEntry =>
        stored(
          CultivationLogEntryMother.handover(direction, {
            userId: garden.owner.id,
            locationId: garden.shared.id,
            recordedBy
          })
        );

      it('is deleted by the owner of the log, whoever recorded it', async () => {
        await deleteAs(garden.owner, handoverBy(garden.editor.username).id);

        expect(repository.stored()).toEqual([]);
      });

      it('is refused to every editor, its author included', async () => {
        const entries = [
          handoverBy(garden.editor.username),
          handoverBy('another-editor')
        ];

        for (const { id } of entries) {
          await expect(deleteAs(garden.editor, id)).rejects.toBeInstanceOf(
            DomainForbiddenException
          );
        }
        expect(repository.stored()).toEqual(entries);
      });

      it('does not exist for a stranger nor for an author without access', async () => {
        const entry = handoverBy(garden.editor.username);
        await garden.endAccess();

        for (const person of [garden.stranger, garden.editor]) {
          await expect(deleteAs(person, entry.id)).rejects.toBeInstanceOf(
            DomainNotFoundException
          );
        }
        expect(repository.stored()).toEqual([entry]);
      });
    }
  );

  it('does not find the entry for a stranger or for whoever lost the access', async () => {
    const entry = sharedWorkBy(garden.editor.username);
    await garden.endAccess();

    for (const person of [garden.stranger, garden.editor]) {
      await expect(deleteAs(person, entry.id)).rejects.toBeInstanceOf(
        DomainNotFoundException
      );
    }
    expect(repository.stored()).toEqual([entry]);
  });

  it('refuses to delete a missing entry as not found', async () => {
    await expect(
      deleteAs(garden.owner, randomCultivationLogEntryId())
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });

  it('answers not found when someone else deletes the entry first', async () => {
    const entry = sharedWorkBy(garden.owner.username);
    jest.spyOn(repository, 'deleteOwned').mockResolvedValue(false);

    await expect(deleteAs(garden.owner, entry.id)).rejects.toBeInstanceOf(
      DomainNotFoundException
    );
  });
});
