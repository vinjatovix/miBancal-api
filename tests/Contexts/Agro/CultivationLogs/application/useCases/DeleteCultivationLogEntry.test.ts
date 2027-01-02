import type { Mock } from 'vitest';

import type { EntryDeletion } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/interfaces/EntryDeletionFollower.js';
import { DeleteCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { DeleteCultivationLogEntryInput } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/interfaces/DeleteCultivationLogEntryInput.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

const DELETED_AT = new Date('2026-12-12T12:00:00.000Z');

describe('DeleteCultivationLogEntry', () => {
  let garden: SharedGarden;
  let repository: CultivationLogEntryRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let follow: Mock<(...args: [EntryDeletion]) => Promise<void>>;
  let useCase: DeleteCultivationLogEntry;

  beforeEach(() => {
    garden = new SharedGarden();
    repository = new CultivationLogEntryRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    follow = vi
      .fn<(...args: [EntryDeletion]) => Promise<void>>()
      .mockResolvedValue(undefined);
    useCase = new DeleteCultivationLogEntry({
      cultivationLogEntryRepository: repository,
      gardenAccess: garden.gardenAccess,
      bedRepository: garden.bedRepository,
      plantInstanceRepository: garden.plantInstanceRepository,
      entryDeletionFollower: { follow },
      unitOfWork,
      clock: () => DELETED_AT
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
    id: string,
    choice: Pick<DeleteCultivationLogEntryInput, 'reopenReminders'> = {}
  ): Promise<void> => useCase.execute({ id, userId, username, ...choice });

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
    vi.spyOn(repository, 'deleteOwned').mockResolvedValue(false);

    await expect(deleteAs(garden.owner, entry.id)).rejects.toBeInstanceOf(
      DomainNotFoundException
    );
  });

  describe('with the choice to reopen what the entry closed', () => {
    const REOPEN = { reopenReminders: true };

    const traceDeletion = (): void => {
      const deletion = unitOfWork.trace(
        'delete',
        repository.deleteOwned.bind(repository)
      );
      vi.spyOn(repository, 'deleteOwned').mockImplementation(deletion);
      follow.mockImplementation(
        unitOfWork.trace('follow', () => Promise.resolve())
      );
    };

    it.each([[{}], [{ reopenReminders: false }]])(
      'changes no reminder when it is %j',
      async (choice) => {
        await deleteAs(
          garden.owner,
          sharedWorkBy(garden.owner.username).id,
          choice
        );

        expect(repository.stored()).toEqual([]);
        expect(follow).not.toHaveBeenCalled();
        expect(unitOfWork.runCount).toBe(0);
      }
    );

    it('follows the deletion once, for the person and in the same unit of work', async () => {
      const entry = sharedWorkBy(garden.editor.username);
      traceDeletion();

      await deleteAs(garden.editor, entry.id, REOPEN);

      expect(repository.stored()).toEqual([]);
      expect(follow.mock.calls).toEqual([
        [
          {
            entry,
            userId: garden.editor.id,
            actor: garden.editor.username,
            at: DELETED_AT
          }
        ]
      ]);
      expect(unitOfWork.tracedCalls).toMatchObject([
        { name: 'delete', insideUnit: true, unit: 1 },
        { name: 'follow', insideUnit: true, unit: 1 }
      ]);
    });

    it('neither deletes nor reopens when the access is refused', async () => {
      const entry = sharedWorkBy(garden.owner.username);

      await expect(
        deleteAs(garden.editor, entry.id, REOPEN)
      ).rejects.toBeInstanceOf(DomainForbiddenException);

      expect(repository.stored()).toEqual([entry]);
      expect(follow).not.toHaveBeenCalled();
    });

    it('reopens nothing when someone else deletes the entry first', async () => {
      const entry = sharedWorkBy(garden.owner.username);
      vi.spyOn(repository, 'deleteOwned').mockResolvedValue(false);

      await expect(
        deleteAs(garden.owner, entry.id, REOPEN)
      ).rejects.toBeInstanceOf(DomainNotFoundException);

      expect(follow).not.toHaveBeenCalled();
    });

    it('changes no reminder when a sowing is deleted without the choice', async () => {
      const bed = garden.addBed(garden.shared);
      const sowing = stored(
        CultivationLogEntryMother.sowing({
          userId: garden.owner.id,
          bedId: bed.id,
          locationId: garden.shared.id
        })
      );

      await deleteAs(garden.owner, sowing.id);

      expect(repository.stored()).toEqual([]);
      expect(follow).not.toHaveBeenCalled();
    });

    it('deletes a sowing with its marks in that unit of work too', async () => {
      const bed = garden.addBed(garden.shared);
      const crop = garden.addCrop(bed, { sownHere: true });
      const sowing = stored(
        CultivationLogEntryMother.sowing({
          userId: garden.owner.id,
          bedId: bed.id,
          locationId: garden.shared.id,
          cropsSnapshot: [{ plantInstanceId: crop.id, plantId: crop.plantId }]
        })
      );
      traceDeletion();

      await deleteAs(garden.owner, sowing.id, REOPEN);

      expect(repository.stored()).toEqual([]);
      expect(
        garden.plantInstanceRepository.getStored(crop.id)?.sownHere
      ).toBeUndefined();
      expect(unitOfWork.runCount).toBe(1);
      expect(unitOfWork.tracedCalls).toMatchObject([
        { name: 'delete', insideUnit: true, unit: 1 },
        { name: 'follow', insideUnit: true, unit: 1 }
      ]);
    });
  });

  describe('of a sowing', () => {
    const sownCrops = (recordedBy = garden.owner.username) => {
      const bed = garden.addBed(garden.shared);
      const crops = [
        garden.addCrop(bed, { sownHere: true }),
        garden.addCrop(bed, { sownHere: true })
      ];
      const entry = stored(
        CultivationLogEntryMother.sowing({
          userId: garden.owner.id,
          bedId: bed.id,
          locationId: garden.shared.id,
          recordedBy,
          cropsSnapshot: crops.map(({ id, plantId }) => ({
            plantInstanceId: id,
            plantId
          }))
        })
      );

      return { bed, crops, entry };
    };

    const current = ({ id }: { id: string }) =>
      garden.plantInstanceRepository.getStored(id);

    it('takes the confirmation back from its crops, all in one unit of work', async () => {
      const { bed, crops, entry } = sownCrops();
      const deletion = unitOfWork.trace(
        'delete',
        repository.deleteOwned.bind(repository)
      );
      const calls = vi
        .spyOn(repository, 'deleteOwned')
        .mockImplementation(deletion);
      const marks = unitOfWork.trace(
        'takeBack',
        garden.plantInstanceRepository.takeBackSowings.bind(
          garden.plantInstanceRepository
        )
      );
      const takeBack = vi
        .spyOn(garden.plantInstanceRepository, 'takeBackSowings')
        .mockImplementation(marks);
      const readAgain = vi.spyOn(repository, 'findOwnedById');
      const raise = vi.spyOn(garden.bedRepository, 'raiseSowingsRevision');

      await deleteAs(garden.owner, entry.id);

      expect(repository.stored()).toEqual([]);
      expect(garden.bedRepository.raisedSowingsRevisions).toEqual([
        { ids: [bed.id], userId: garden.owner.id }
      ]);
      for (const crop of crops) {
        expect(current(crop)).toMatchObject({
          version: 1,
          metadata: {
            updatedAt: DELETED_AT,
            updatedBy: garden.owner.username
          }
        });
        expect(current(crop)?.sownHere).toBeUndefined();
      }
      expect(unitOfWork.tracedCalls).toMatchObject([
        { name: 'delete', insideUnit: true, unit: 1 },
        { name: 'takeBack', insideUnit: true, unit: 1 }
      ]);
      const order = [raise, readAgain, calls, takeBack].map(
        (spy) => spy.mock.invocationCallOrder.at(-1) ?? 0
      );
      expect(order).toEqual(order.toSorted((one, other) => one - other));
    });

    it('is not found when it is gone on the new read, and changes no crop', async () => {
      const { crops, entry } = sownCrops();
      vi.spyOn(repository, 'findOwnedById').mockResolvedValue(null);

      await expect(deleteAs(garden.owner, entry.id)).rejects.toBeInstanceOf(
        DomainNotFoundException
      );
      expect(crops.map((crop) => current(crop)?.sownHere)).toEqual([
        true,
        true
      ]);
    });

    it('is allowed to an editor only when they recorded it', async () => {
      const own = sownCrops(garden.editor.username);
      const ofTheOwner = sownCrops();

      await deleteAs(garden.editor, own.entry.id);
      await expect(
        deleteAs(garden.editor, ofTheOwner.entry.id)
      ).rejects.toBeInstanceOf(DomainForbiddenException);

      expect(repository.stored()).toEqual([ofTheOwner.entry]);
      expect(ofTheOwner.crops.map((crop) => current(crop)?.sownHere)).toEqual([
        true,
        true
      ]);
    });

    it('is the only deletion that opens a unit of work or touches a crop', async () => {
      const takeBack = vi.spyOn(
        garden.plantInstanceRepository,
        'takeBackSowings'
      );

      await deleteAs(garden.owner, sharedWorkBy(garden.owner.username).id);

      expect(unitOfWork.runCount).toBe(0);
      expect(takeBack).not.toHaveBeenCalled();
    });
  });

  it('deletes a planting without touching its crops or the counter of the bed', async () => {
    const takeBack = vi.spyOn(
      garden.plantInstanceRepository,
      'takeBackSowings'
    );
    const planting = stored(
      CultivationLogEntryMother.seedlingPlanting({
        userId: garden.owner.id,
        bedId: garden.addBed(garden.shared).id,
        locationId: garden.shared.id,
        recordedBy: garden.editor.username
      })
    );

    await deleteAs(garden.editor, planting.id);

    expect(repository.stored()).toEqual([]);
    expect(takeBack).not.toHaveBeenCalled();
    expect(garden.bedRepository.raisedSowingsRevisions).toEqual([]);
  });
});
