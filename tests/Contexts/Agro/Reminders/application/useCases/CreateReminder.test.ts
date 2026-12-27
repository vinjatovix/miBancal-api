import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { CreateReminder } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/CreateReminder.js';
import type { CreateReminderInput } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/interfaces/CreateReminderInput.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ActiveAnomalySlugReaderMock } from '../../__mocks__/ActiveAnomalySlugReaderMock.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';

const ACTOR = 'gardener';
const NOW = new Date('2026-12-02T08:00:00.000Z');

describe('CreateReminder', () => {
  let reminders: ReminderRepositoryMock;
  let beds: BedRepositoryMock;
  let crops: PlantInstanceRepositoryMock;
  let anomalies: ActiveAnomalySlugReaderMock;
  let useCase: CreateReminder;
  const userId = randomUserId();
  const bed = BedFactory.create({ userId });

  const bedInput = (
    overrides: Partial<CreateReminderInput> = {}
  ): CreateReminderInput => ({
    id: randomReminderId(),
    userId,
    scope: 'bed',
    bedId: bed.id,
    type: 'watering',
    scheduledDate: '2026-12-05',
    ...overrides
  });

  const cropInput = (plantInstanceIds: string[]): CreateReminderInput =>
    bedInput({ scope: 'crops', plantInstanceIds });

  const addCrop = (
    overrides: Parameters<typeof PlantInstanceMother.create>[0] = {}
  ) => {
    const crop = PlantInstanceMother.create({
      userId,
      bedId: bed.id,
      ...overrides
    });
    crops.addToStorage(crop);
    return crop;
  };

  beforeEach(() => {
    reminders = new ReminderRepositoryMock();
    beds = new BedRepositoryMock();
    crops = new PlantInstanceRepositoryMock();
    anomalies = new ActiveAnomalySlugReaderMock();
    beds.addToStorage(bed);
    useCase = new CreateReminder({
      reminderRepository: reminders,
      gardenAccess: gardenAccessOver({
        bedRepository: beds,
        plantInstanceRepository: crops
      }),
      anomalyReadRepository: anomalies,
      clock: () => NOW
    });
  });

  it('should plan a pending bed reminder owned by the caller with audit data from the clock', async () => {
    const input = bedInput({ notes: 'deep soak' });

    const reminder = await useCase.execute(input, ACTOR);

    expect(reminder.toPrimitives()).toEqual({
      id: input.id,
      userId,
      scope: 'bed',
      bedId: bed.id,
      type: 'watering',
      scheduledDate: '2026-12-05',
      status: 'pending',
      notes: 'deep soak',
      origin: 'user',
      metadata: {
        createdAt: NOW,
        createdBy: ACTOR,
        updatedAt: NOW,
        updatedBy: ACTOR
      },
      version: 0
    });
    expect(reminders.getStoredPrimitives(input.id)).toEqual(
      reminder.toPrimitives()
    );
  });

  it('should plan a crop reminder for living crops of the bed, in the order sent', async () => {
    const [first, second, third] = [addCrop(), addCrop(), addCrop()];
    const ids = [third.id, first.id, second.id];

    const reminder = await useCase.execute(cropInput(ids), ACTOR);

    expect(reminder.target.scope).toBe('crops');
    expect(reminder.target.plantInstanceIds).toEqual(ids);
    expect(reminders.getStoredPrimitives(reminder.id)).toMatchObject({
      scope: 'crops',
      plantInstanceIds: ids
    });
  });

  it('should never read crops for a bed reminder', async () => {
    const read = jest.spyOn(crops, 'findActiveOfAnyOwnerByIds');

    await useCase.execute(bedInput(), ACTOR);

    expect(read).not.toHaveBeenCalled();
  });

  it('should plan a treatment for crops linked to an active anomaly', async () => {
    anomalies.givenActive('aphid');
    const crop = addCrop();

    const reminder = await useCase.execute(
      { ...cropInput([crop.id]), type: 'treatment', anomalySlug: 'aphid' },
      ACTOR
    );

    expect(reminder.anomalySlug).toBe('aphid');
    expect(reminder.target.plantInstanceIds).toEqual([crop.id]);
  });

  it.each([
    ['a missing bed', () => bedInput({ bedId: randomBedId() })],
    ['a bed of another user', () => bedInput({ userId: randomUserId() })]
  ])('should answer not found for %s', async (_case, build) => {
    const create = useCase.execute(build(), ACTOR);

    await expect(create).rejects.toBeInstanceOf(DomainNotFoundException);
    reminders.assertNothingCreated();
  });

  it('should answer not found for a missing bed before reading any crop', async () => {
    const crop = addCrop();
    const read = jest.spyOn(crops, 'findActiveOfAnyOwnerByIds');

    const create = useCase.execute(
      { ...cropInput([crop.id]), bedId: randomBedId() },
      ACTOR
    );

    await expect(create).rejects.toBeInstanceOf(DomainNotFoundException);
    expect(read).not.toHaveBeenCalled();
  });

  it('should answer not found naming each missing crop', async () => {
    const crop = addCrop();

    const create = useCase.execute(
      cropInput([crop.id, randomReminderId()]),
      ACTOR
    );

    await expect(create).rejects.toBeInstanceOf(DomainNotFoundException);
    await expect(create).rejects.toHaveProperty(['errors'], {
      'plantInstanceIds.1': 'not found'
    });
    reminders.assertNothingCreated();
  });

  it('should reject crops that live in another bed', async () => {
    const crop = addCrop({ bedId: randomBedId() });

    const create = useCase.execute(cropInput([crop.id]), ACTOR);

    await expect(create).rejects.toBeInstanceOf(InvalidArgumentException);
    await expect(create).rejects.toHaveProperty([
      'errors',
      'plantInstanceIds.0'
    ]);
    reminders.assertNothingCreated();
  });

  it.each([CropGrowthStatus.HARVESTED, CropGrowthStatus.DEAD])(
    'should reject a %s crop as a conflict',
    async (growthStatus) => {
      const living = addCrop();
      const ended = addCrop({ growthStatus });

      const create = useCase.execute(cropInput([living.id, ended.id]), ACTOR);

      await expect(create).rejects.toBeInstanceOf(DomainConflictException);
      await expect(create).rejects.toHaveProperty([
        'errors',
        'plantInstanceIds.1'
      ]);
      reminders.assertNothingCreated();
    }
  );

  it('should propagate a reused id as a conflict', async () => {
    const input = bedInput();
    await useCase.execute(input, ACTOR);

    const again = useCase.execute(input, ACTOR);

    await expect(again).rejects.toBeInstanceOf(DomainConflictException);
  });

  describe('in a shared garden', () => {
    let garden: SharedGarden;

    beforeEach(() => {
      garden = new SharedGarden();
      useCase = new CreateReminder({
        reminderRepository: reminders,
        gardenAccess: garden.gardenAccess,
        anomalyReadRepository: anomalies,
        clock: () => NOW
      });
    });

    it('should give the reminder of an editor to the owner and sign it as the editor', async () => {
      const shared = garden.addBed(garden.shared);
      const crop = garden.addCrop(shared);

      const reminder = await useCase.execute(
        {
          ...cropInput([crop.id]),
          userId: garden.editor.id,
          bedId: shared.id
        },
        garden.editor.username
      );

      expect(reminders.getStoredPrimitives(reminder.id)).toMatchObject({
        userId: garden.owner.id,
        plantInstanceIds: [crop.id],
        metadata: {
          createdBy: garden.editor.username,
          updatedBy: garden.editor.username
        }
      });
    });

    it('should answer an editor the same for a missing crop and for one of an unshared location', async () => {
      const shared = garden.addBed(garden.shared);
      const hidden = garden.addCrop(garden.addBed(garden.unshared));

      for (const cropId of [hidden.id, randomReminderId()]) {
        const create = useCase.execute(
          {
            ...cropInput([cropId]),
            userId: garden.editor.id,
            bedId: shared.id
          },
          garden.editor.username
        );

        await expect(create).rejects.toBeInstanceOf(DomainNotFoundException);
        await expect(create).rejects.toHaveProperty(['errors'], {
          'plantInstanceIds.0': 'not found'
        });
      }
      reminders.assertNothingCreated();
    });

    it('should reject a bed of one owner with crops of another', async () => {
      const shared = garden.addBed(garden.shared);
      const ownCrop = garden.addCrop(garden.addBed(garden.editorsOwn));

      const create = useCase.execute(
        {
          ...cropInput([ownCrop.id]),
          userId: garden.editor.id,
          bedId: shared.id
        },
        garden.editor.username
      );

      await expect(create).rejects.toBeInstanceOf(InvalidArgumentException);
      reminders.assertNothingCreated();
    });

    it('should not find a bed of an unshared location for an editor', async () => {
      const hidden = garden.addBed(garden.unshared);

      const create = useCase.execute(
        bedInput({ userId: garden.editor.id, bedId: hidden.id }),
        garden.editor.username
      );

      await expect(create).rejects.toBeInstanceOf(DomainNotFoundException);
      reminders.assertNothingCreated();
    });
  });

  describe('linking a treatment to an anomaly', () => {
    const treatment = (anomalySlug: string): CreateReminderInput =>
      bedInput({ type: 'treatment', anomalySlug });

    it('should store the link to an active anomaly on a user reminder', async () => {
      anomalies.givenActive('aphid');
      const input = treatment('aphid');

      const reminder = await useCase.execute(input, ACTOR);

      expect(reminder.anomalySlug).toBe('aphid');
      expect(reminder.origin).toBe('user');
      expect(reminders.getStoredPrimitives(input.id)).toMatchObject({
        anomalySlug: 'aphid',
        origin: 'user'
      });
      anomalies.assertCalledOnceWith(['aphid']);
    });

    it('should reject a slug that names no active anomaly on the anomaly slug field', async () => {
      const create = useCase.execute(treatment('retired-blight'), ACTOR);

      await expect(create).rejects.toBeInstanceOf(InvalidArgumentException);
      await expect(create).rejects.toHaveProperty(['errors', 'anomalySlug']);
      reminders.assertNothingCreated();
    });

    it.each([
      ['a missing bed', () => bedInput({ bedId: randomBedId() })],
      ['a bed of another user', () => bedInput({ userId: randomUserId() })]
    ])(
      'should answer not found for %s before checking the anomaly',
      async (_case, build) => {
        const create = useCase.execute(
          { ...build(), type: 'treatment', anomalySlug: 'aphid' },
          ACTOR
        );

        await expect(create).rejects.toBeInstanceOf(DomainNotFoundException);
        anomalies.assertNotCalled();
      }
    );

    it('should look up the trimmed slug', async () => {
      anomalies.givenActive('aphid');

      const reminder = await useCase.execute(treatment('  aphid '), ACTOR);

      expect(reminder.anomalySlug).toBe('aphid');
      anomalies.assertCalledOnceWith(['aphid']);
    });

    it.each([
      ['a malformed slug', () => treatment('Powdery Mildew')],
      [
        'a slug on a reminder that is not a treatment',
        () => bedInput({ type: 'watering', anomalySlug: 'aphid' })
      ]
    ])(
      'should reject %s without reading the anomaly catalog',
      async (_case, build) => {
        const create = useCase.execute(build(), ACTOR);

        await expect(create).rejects.toHaveProperty(['errors', 'anomalySlug']);
        anomalies.assertNotCalled();
        reminders.assertNothingCreated();
      }
    );

    it('should not read the anomaly catalog without a slug', async () => {
      await useCase.execute(bedInput(), ACTOR);

      anomalies.assertNotCalled();
    });
  });
});
