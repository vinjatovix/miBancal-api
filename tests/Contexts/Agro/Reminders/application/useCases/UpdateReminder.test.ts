import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { ReminderReopener } from '../../../../../../src/Contexts/Agro/Reminders/application/services/ReminderReopener.js';
import type { UpdateReminderInput } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/interfaces/UpdateReminderInput.js';
import { UpdateReminder } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/UpdateReminder.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderPrimitives.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  createUserId,
  randomUserId
} from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainForbiddenException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const ACTOR = 'gardener';
const NOW = new Date('2026-12-06T09:30:00.000Z');

const REOPENING = { status: 'pending' } as const;

describe('UpdateReminder', () => {
  let reminders: ReminderRepositoryMock;
  let garden: SharedGarden;
  let unitOfWork: UnitOfWorkMock;
  let useCase: UpdateReminder;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    useCase = new UpdateReminder({
      reminderRepository: reminders,
      reminderReopener: new ReminderReopener({
        reminderRepository: reminders,
        plantInstanceRepository: garden.plantInstanceRepository,
        gardenAccess: garden.gardenAccess
      }),
      gardenAccess: garden.gardenAccess,
      unitOfWork,
      clock: () => NOW
    });
  });

  it("should answer not found for another user's reminder", async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);

    const update = useCase.execute(
      { id: reminder.id, userId: randomUserId(), status: 'completed' },
      ACTOR,
      [0]
    );

    await expect(update).rejects.toBeInstanceOf(DomainNotFoundException);
    reminders.assertUpdateNotCalled();
  });

  it('should let an editor change the reminder of a shared bed and sign as them', async () => {
    const reminder = ReminderMother.withNotes('of the owner', {
      userId: garden.owner.id,
      bedId: garden.addBed(garden.shared).id
    });
    reminders.addToStorage(reminder);

    await useCase.execute(
      { id: reminder.id, userId: garden.editor.id, notes: 'of the editor' },
      garden.editor.username,
      [0]
    );

    expect(reminders.getLastUpdateArgs()[1]).toMatchObject({
      userId: garden.owner.id,
      notes: 'of the editor',
      notesByOther: true,
      metadata: {
        createdBy: ReminderMother.ACTOR,
        updatedBy: garden.editor.username
      }
    });
  });

  it('should reject a stale version without writing', async () => {
    const reminder = ReminderMother.pendingForBed({ version: 2 });
    reminders.addToStorage(reminder);

    const update = useCase.execute(
      { id: reminder.id, userId: reminder.userId, status: 'completed' },
      ACTOR,
      [1]
    );

    await expect(update).rejects.toBeInstanceOf(DomainStaleVersionException);
    reminders.assertUpdateNotCalled();
  });

  it('should complete with the clock instant and advance the version', async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      { id: reminder.id, userId: reminder.userId, status: 'completed' },
      ACTOR,
      [0]
    );

    const [current, next] = reminders.getLastUpdateArgs();
    expect(current.status).toBe('pending');
    expect(next).toMatchObject({ status: 'completed', resolvedAt: NOW });
    expect(updated.version).toBe(1);
  });

  it('should keep the version when nothing changes', async () => {
    const reminder = ReminderMother.completed();
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      { id: reminder.id, userId: reminder.userId, status: 'completed' },
      ACTOR,
      [0]
    );

    expect(updated.version).toBe(0);
    expect(updated.resolvedAt).toEqual(ReminderMother.RESOLVED_AT);
  });

  it('should dismiss with the trimmed reason', async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      {
        id: reminder.id,
        userId: reminder.userId,
        status: 'dismissed',
        dismissedReason: ' rain '
      },
      ACTOR,
      [0]
    );

    expect(updated.dismissedReason).toBe('rain');
  });

  it('should leave omitted details unchanged', async () => {
    const reminder = ReminderMother.withNotes('kept', { type: 'pruning' });
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      { id: reminder.id, userId: reminder.userId, scheduledDate: '2026-12-24' },
      ACTOR,
      [0]
    );

    expect(updated.scheduledDate.toString()).toBe('2026-12-24');
    expect(updated.notes).toBe('kept');
    expect(updated.type).toBe('pruning');
  });

  it('should remove the notes on null', async () => {
    const reminder = ReminderMother.withNotes('old');
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      { id: reminder.id, userId: reminder.userId, notes: null },
      ACTOR,
      [0]
    );

    expect(updated.notes).toBeUndefined();
    expect(reminders.getLastUpdateArgs()[1]).not.toHaveProperty('notes');
  });

  it('should reject details on a resolved reminder without writing', async () => {
    const reminder = ReminderMother.completed();
    reminders.addToStorage(reminder);

    const update = useCase.execute(
      { id: reminder.id, userId: reminder.userId, type: 'harvest' },
      ACTOR,
      [0]
    );

    await expect(update).rejects.toBeInstanceOf(DomainConflictException);
    reminders.assertUpdateNotCalled();
  });

  it('should reject a change of type on a system reminder without writing', async () => {
    const reminder = ReminderMother.systemAnomalyRisk(
      'emergenceWindow',
      'aphid'
    );
    reminders.addToStorage(reminder);

    const update = useCase.execute(
      { id: reminder.id, userId: reminder.userId, type: 'watering' },
      ACTOR,
      [0]
    );

    await expect(update).rejects.toBeInstanceOf(DomainConflictException);
    reminders.assertUpdateNotCalled();
  });

  it('should save a rescheduled deferred reminder without its deferral', async () => {
    const reminder = ReminderMother.deferred(['2026-12-08']);
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      { id: reminder.id, userId: reminder.userId, scheduledDate: '2026-12-15' },
      ACTOR,
      [reminder.version]
    );

    expect(updated.deferral).toBeUndefined();
    expect(reminders.getLastUpdateArgs()[1]).not.toHaveProperty('deferral');
  });

  describe('of finished work on crops', () => {
    let home: Bed;

    beforeEach(() => {
      home = garden.addBed(garden.shared);
    });

    const growingIn = (bed: Bed): PlantInstance =>
      garden.addCrop(bed, { growthStatus: CropGrowthStatus.GROWING });

    const finishedFor = (crops: readonly PlantInstance[]): Reminder => {
      const reminder = ReminderMother.forCrops(
        home.id,
        crops.map(({ id }) => id),
        {
          userId: garden.owner.id,
          status: 'completed',
          resolvedAt: ReminderMother.RESOLVED_AT,
          resolutionCode: 'actionLogged'
        }
      );
      reminders.addToStorage(reminder);

      return reminder;
    };

    const changeAs = (
      { id: userId, username }: UserSessionInfo,
      { id }: Reminder,
      changes: Omit<UpdateReminderInput, 'id' | 'userId'> = REOPENING,
      versions: readonly number[] = [0]
    ): Promise<Reminder> =>
      useCase.execute({ id, userId, ...changes }, username, versions);

    const partsOf = async ({ id }: Reminder): Promise<ReminderPrimitives[]> =>
      (await reminders.findAllOwnedBy(garden.owner.id))
        .filter((stored) => stored.id !== id)
        .map((part) => part.toPrimitives());

    it('should reopen it in the bed where its crops are now', async () => {
      const other = garden.addBed(garden.unshared);
      const crop = growingIn(other);

      const reopened = await changeAs(garden.owner, finishedFor([crop]));

      const expected = {
        bedId: other.id,
        plantInstanceIds: [crop.id],
        status: 'pending',
        version: 1,
        metadata: { updatedAt: NOW, updatedBy: garden.owner.username }
      };
      expect(reopened.toPrimitives()).toMatchObject(expected);
      expect(reopened.toPrimitives()).not.toHaveProperty('resolutionCode');
      expect(reminders.getStored(reopened.id)?.toPrimitives()).toMatchObject(
        expected
      );
      expect(await partsOf(reopened)).toEqual([]);
    });

    it('should divide it between two beds, with the other changes of the request in both', async () => {
      const [first, second] = [
        growingIn(garden.addBed(garden.shared)),
        growingIn(garden.addBed(garden.unshared))
      ];
      const reminder = finishedFor([first, second]);

      const reopened = await changeAs(garden.owner, reminder, {
        status: 'pending',
        scheduledDate: '2026-12-24',
        notes: 'Again'
      });

      const shared = {
        status: 'pending',
        scheduledDate: '2026-12-24',
        notes: 'Again',
        version: 1,
        metadata: { updatedBy: garden.owner.username }
      };
      expect(reopened.toPrimitives()).toMatchObject({
        ...shared,
        bedId: first.bedId,
        plantInstanceIds: [first.id]
      });
      const parts = await partsOf(reminder);
      expect(parts).toHaveLength(1);
      expect(parts[0]).toMatchObject({
        ...shared,
        bedId: second.bedId,
        plantInstanceIds: [second.id]
      });
      expect(parts[0]).not.toHaveProperty('resolutionCode');
      expect(parts[0]).not.toHaveProperty('resolvedAt');
    });

    it('should keep in its bed one whose crops were all removed there', async () => {
      const removed = PlantInstanceMother.removedWith(
        CropEndReason.HARVESTED,
        undefined,
        { userId: createUserId(garden.owner.id), bedId: home.id }
      );
      garden.plantInstanceRepository.addToStorage(removed);

      const reopened = await changeAs(garden.editor, finishedFor([removed]));

      expect(reopened.toPrimitives()).toMatchObject({
        bedId: home.id,
        plantInstanceIds: [removed.id],
        status: 'pending'
      });
    });

    it('should start each attempt from what was stored', async () => {
      unitOfWork.retryWorkOnce();
      const write = jest
        .spyOn(reminders, 'updateWithDiff')
        .mockResolvedValue('written');
      const reminder = finishedFor([growingIn(garden.addBed(garden.shared))]);

      const reopened = await changeAs(garden.owner, reminder);

      const [first, second] = write.mock.calls;
      expect(second).toEqual(first);
      expect(first?.[0]).toMatchObject({ status: 'completed', bedId: home.id });
      expect(reopened.version).toBe(1);
    });

    it('should forbid an editor every change once a crop left for an unshared place', async () => {
      const reminder = finishedFor([
        growingIn(home),
        growingIn(garden.addBed(garden.unshared))
      ]);

      for (const changes of [
        { status: 'pending' as const },
        { status: 'dismissed' as const },
        { notes: 'Changed' }
      ]) {
        await expect(
          changeAs(garden.editor, reminder, changes, [7])
        ).rejects.toBeInstanceOf(DomainForbiddenException);
      }
      reminders.assertUpdateNotCalled();
    });

    it('should forbid it when the crop leaves between the opening and the unit', async () => {
      const crop = growingIn(home);
      const hidden = garden.addBed(garden.unshared);
      const reminder = finishedFor([crop]);
      const run = unitOfWork.run.bind(unitOfWork);
      jest.spyOn(unitOfWork, 'run').mockImplementation((work) => {
        garden.plantInstanceRepository.addToStorage(
          PlantInstanceMother.create({
            id: crop.id,
            userId: crop.userId,
            bedId: hidden.id,
            growthStatus: CropGrowthStatus.GROWING
          })
        );
        return run(work);
      });

      await expect(changeAs(garden.editor, reminder)).rejects.toBeInstanceOf(
        DomainForbiddenException
      );
      reminders.assertUpdateNotCalled();
      reminders.assertNothingCreated();
    });

    it('should answer stale when it changed before the write', async () => {
      jest
        .spyOn(reminders, 'updateWithDiff')
        .mockRejectedValue(new DomainStaleVersionException('changed'));

      await expect(
        changeAs(garden.owner, finishedFor([growingIn(home)]))
      ).rejects.toBeInstanceOf(DomainStaleVersionException);
    });

    it('should read no crop when the change does not reopen or is for the whole bed', async () => {
      const ofBed = ReminderMother.completed({
        userId: garden.owner.id,
        bedId: home.id
      });
      reminders.addToStorage(ofBed);
      const ofCrops = finishedFor([growingIn(garden.addBed(garden.shared))]);
      const pending = ReminderMother.forCrops(
        home.id,
        [growingIn(garden.addBed(garden.shared)).id],
        { userId: garden.owner.id }
      );
      reminders.addToStorage(pending);

      await changeAs(garden.owner, ofBed);
      await changeAs(garden.owner, pending);
      await changeAs(garden.owner, ofCrops, { status: 'dismissed' });

      expect(garden.plantInstanceRepository.ownedByIdsQueries).toEqual([]);
      expect(unitOfWork.runCount).toBe(0);
      for (const { id } of [ofCrops, pending]) {
        expect(reminders.getStored(id)?.target.bedId).toBe(home.id);
      }
    });
  });
});
