import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { BedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import {
  randomPlantId,
  type PlantId
} from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { RemindersFollowCrops } from '../../../../../../src/Contexts/Agro/Reminders/application/services/RemindersFollowCrops.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderPrimitives.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConcurrentModificationException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const DAY = '2026-12-10';
const EARLIER_DAY = '2026-12-01';
const AT = new Date('2026-12-13T12:00:00.000Z');

describe('RemindersFollowCrops', () => {
  const ownerId = randomUserId();
  const [home, other, third] = [randomBedId(), randomBedId(), randomBedId()];
  let reminders: ReminderRepositoryMock;
  let crops: PlantInstanceRepositoryMock;
  let service: RemindersFollowCrops;

  beforeEach(() => {
    reminders = new ReminderRepositoryMock();
    crops = new PlantInstanceRepositoryMock();
    service = new RemindersFollowCrops({
      reminderRepository: reminders,
      plantInstanceRepository: crops
    });
  });

  const stored = (crop: PlantInstance): PlantInstance => {
    crops.addToStorage(crop);
    return crop;
  };

  const staying = (
    growthStatus: CropGrowthStatus = CropGrowthStatus.GROWING
  ): PlantInstance =>
    stored(
      PlantInstanceMother.create({ userId: ownerId, bedId: home, growthStatus })
    );

  const movedTo = (
    bedId: BedId,
    days: readonly string[] = [DAY],
    plantId: PlantId = randomPlantId()
  ): PlantInstance =>
    stored(
      PlantInstanceMother.withTransplants(
        [home, ...days.slice(1).map(() => third), bedId],
        days,
        { userId: ownerId, plantId, growthStatus: CropGrowthStatus.GROWING }
      )
    );

  const reminderFor = (
    held: readonly PlantInstance[],
    overrides: ReminderOverrides = {}
  ): Reminder => {
    const reminder = ReminderMother.forCrops(
      home,
      held.map(({ id }) => id),
      { userId: ownerId, ...overrides }
    );
    reminders.addToStorage(reminder);

    return reminder;
  };

  type FollowTarget =
    | PlantInstance
    | { readonly crop: PlantInstance; readonly toSeedbed: boolean };

  const follow = (
    moved: readonly FollowTarget[],
    defaultToSeedbed: boolean = false
  ): Promise<void> =>
    service.follow({
      ownerId,
      crops: moved.map((item) =>
        'crop' in item
          ? { id: item.crop.id, toSeedbed: item.toSeedbed }
          : { id: item.id, toSeedbed: defaultToSeedbed }
      ),
      on: CalendarDate.parse(DAY, 'day'),
      at: AT
    });

  const all = async (): Promise<ReminderPrimitives[]> =>
    (await reminders.findAllOwnedBy(ownerId)).map((reminder) =>
      reminder.toPrimitives()
    );

  const storedAs = ({ id }: Reminder): ReminderPrimitives | undefined =>
    reminders.getStored(id)?.toPrimitives();

  const partsOf = async (
    ...originals: Reminder[]
  ): Promise<ReminderPrimitives[]> => {
    const ids = new Set<string>(originals.map(({ id }) => id));

    return (await all()).filter(({ id }) => !ids.has(id));
  };

  const idsOf = (held: readonly PlantInstance[]): string[] =>
    held.map(({ id }) => id);

  describe('after a transplant', () => {
    it('takes a reminder whole to the bed of its crops', async () => {
      const held = [movedTo(other), movedTo(other)];
      const reminder = reminderFor(held);

      await follow(held);

      expect(await all()).toEqual([
        expect.objectContaining({
          id: reminder.id,
          bedId: other,
          plantInstanceIds: idsOf(held),
          status: 'pending',
          version: 1
        })
      ]);
      expect(storedAs(reminder)?.metadata).toMatchObject({
        updatedAt: AT,
        updatedBy: 'system'
      });
    });

    it('separates the crops that moved from those that stay', async () => {
      const [moved, stays] = [movedTo(other), staying()];
      const reminder = reminderFor([moved, stays]);

      await follow([moved]);

      expect(storedAs(reminder)).toMatchObject({
        bedId: home,
        plantInstanceIds: [stays.id],
        version: 1
      });
      expect(await partsOf(reminder)).toEqual([
        expect.objectContaining({
          bedId: other,
          plantInstanceIds: [moved.id],
          version: 1
        })
      ]);
    });

    it('moves every reminder of one crop', async () => {
      const crop = movedTo(other);
      const both = [
        reminderFor([crop]),
        reminderFor([crop], { type: 'pruning' })
      ];

      await follow([crop]);

      expect(both.map((reminder) => storedAs(reminder)?.bedId)).toEqual([
        other,
        other
      ]);
    });

    it('leaves the reminder of the bed and the finished ones of the crop', async () => {
      const crop = movedTo(other);
      const ofBed = ReminderMother.forBed(home, { userId: ownerId });
      reminders.addToStorage(ofBed);
      const finished = reminderFor([crop], {
        status: 'completed',
        resolvedAt: ReminderMother.RESOLVED_AT
      });

      await follow([crop]);

      expect(storedAs(ofBed)).toEqual(ofBed.toPrimitives());
      expect(storedAs(finished)).toEqual(finished.toPrimitives());
      reminders.assertUpdateNotCalled();
    });

    it('does not write a reminder that is already with its crops', async () => {
      const crop = movedTo(other);
      reminderFor([crop], { bedId: other });

      await follow([crop]);

      reminders.assertUpdateNotCalled();
      reminders.assertNothingCreated();
    });

    it('counts removed and harvested crops as crops that do not grow', async () => {
      const moved = movedTo(other);
      const removed = stored(
        PlantInstanceMother.removedWith(CropEndReason.HARVESTED, undefined, {
          userId: ownerId,
          bedId: home
        })
      );
      const reminder = reminderFor([
        removed,
        staying(CropGrowthStatus.HARVESTED),
        moved
      ]);

      await follow([moved]);

      expect(storedAs(reminder)).toMatchObject({
        bedId: other,
        plantInstanceIds: [moved.id]
      });
      expect(await partsOf(reminder)).toEqual([]);
    });

    it('reads no crop when none has a pending reminder', async () => {
      const crop = movedTo(other);

      await follow([crop]);

      reminders.assertFindPendingForCropsHasBeenCalledWith(ownerId, [crop.id]);
      expect(crops.ownedByIdsQueries).toEqual([]);
    });

    it('reads the crops of every set in one query', async () => {
      const [first, second] = [movedTo(other), movedTo(other)];
      const stays = staying();
      reminderFor([first, stays]);
      reminderFor([second, stays]);

      await follow([first, second]);

      expect(crops.ownedByIdsQueries).toHaveLength(1);
      expect(new Set(crops.ownedByIdsQueries[0]?.ids)).toEqual(
        new Set(idsOf([first, second, stays]))
      );
    });

    it('asks for another attempt when a reminder changed meanwhile', async () => {
      const crop = movedTo(other);
      reminderFor([crop]);
      jest
        .spyOn(reminders, 'updateWithDiff')
        .mockRejectedValue(new DomainStaleVersionException('changed'));

      await expect(follow([crop])).rejects.toBeInstanceOf(
        DomainConcurrentModificationException
      );
    });
  });

  describe('when the move was the planned work', () => {
    const transplantDue = (
      held: readonly PlantInstance[],
      scheduledDate: string
    ): Reminder => reminderFor(held, { type: 'transplant', scheduledDate });

    const COMPLETED = {
      bedId: other,
      status: 'completed',
      resolvedAt: AT,
      resolutionCode: 'actionLogged',
      version: 1
    };

    const PENDING = { bedId: other, status: 'pending', version: 1 };

    it.each([
      ['before the move', '2026-11-01', COMPLETED],
      ['on its day', '2026-12-10', COMPLETED],
      ['7 days later', '2026-12-17', COMPLETED],
      ['8 days later', '2026-12-18', PENDING]
    ])(
      'writes once the reminder of several crops due %s',
      async (_case, day, expected) => {
        const held = [movedTo(other), movedTo(other)];
        const reminder = transplantDue(held, day);
        const write = jest.spyOn(reminders, 'updateWithDiff');

        await follow(held);

        expect(storedAs(reminder)).toMatchObject(expected);
        expect(write).toHaveBeenCalledTimes(1);
      }
    );

    it('completes the one that is due and leaves the one due later', async () => {
      const held = [movedTo(other), movedTo(other)];
      const later = transplantDue(held, '2026-12-15');
      const due = transplantDue(held, '2026-12-10');
      const alsoDue = transplantDue(held, '2026-12-09');

      await follow(held);

      expect(storedAs(due)).toMatchObject(COMPLETED);
      expect(storedAs(alsoDue)).toMatchObject(COMPLETED);
      expect(storedAs(later)).toMatchObject(PENDING);
    });

    it('completes the part that moved, inserted once, and not the group that stays', async () => {
      const moved = [movedTo(other), movedTo(other)];
      const stay = [staying(), staying()];
      const reminder = transplantDue([...moved, ...stay], DAY);

      await follow(moved);

      expect(storedAs(reminder)).toMatchObject({
        bedId: home,
        plantInstanceIds: idsOf(stay),
        status: 'pending'
      });
      expect(await partsOf(reminder)).toEqual([
        expect.objectContaining({
          ...COMPLETED,
          plantInstanceIds: idsOf(moved)
        })
      ]);
    });

    it('completes the part of each bed when the crops go to several', async () => {
      const toOther = [movedTo(other), movedTo(other)];
      const toThird = [movedTo(third), movedTo(third)];
      const reminder = transplantDue([...toOther, ...toThird], '2026-12-12');

      await follow([...toOther, ...toThird]);

      expect((await all()).map(({ bedId, status }) => [bedId, status])).toEqual(
        [
          [other, 'completed'],
          [third, 'completed']
        ]
      );
      expect(storedAs(reminder)?.plantInstanceIds).toEqual(idsOf(toOther));
    });

    it('leaves a set of one crop, also a separated one, to the log entry of the move', async () => {
      const [alone, separated] = [movedTo(other), movedTo(third)];
      transplantDue([alone], DAY);
      transplantDue([separated, staying()], DAY);

      await follow([alone, separated]);

      expect((await all()).map(({ status }) => status)).toEqual([
        'pending',
        'pending',
        'pending'
      ]);
    });

    it.each<[string, string, string]>([
      ['due that day', DAY, 'completed'],
      ['due later that week', '2026-12-14', 'pending']
    ])(
      'leaves a reminder %s as the second move of the day finds it',
      async (_case, day, status) => {
        const held = [movedTo(other, [DAY, DAY]), movedTo(other, [DAY, DAY])];
        const reminder = transplantDue(held, day);

        await follow(held);

        expect(storedAs(reminder)?.status).toBe(status);
      }
    );

    it('completes an early one when only some of its crops had moved that day', async () => {
      const held = [movedTo(other, [DAY, DAY]), movedTo(other)];
      const reminder = transplantDue(held, '2026-12-14');

      await follow(held);

      expect(storedAs(reminder)?.status).toBe('completed');
    });

    it('does not count a move of an earlier day', async () => {
      const held = [EARLIER_DAY, EARLIER_DAY].map((day) =>
        movedTo(other, [day, DAY])
      );
      const reminder = transplantDue(held, '2026-12-14');

      await follow(held);

      expect(storedAs(reminder)?.status).toBe('completed');
    });

    it('completes one that was already in the new bed', async () => {
      const held = [movedTo(other), movedTo(other)];
      const reminder = reminderFor(held, {
        type: 'transplant',
        scheduledDate: DAY,
        bedId: other
      });

      await follow(held);

      expect(storedAs(reminder)).toMatchObject(COMPLETED);
    });

    it('leaves pending one with a crop that this move did not take', async () => {
      const [moved, alreadyThere] = [
        movedTo(other),
        movedTo(other, [EARLIER_DAY])
      ];
      const reminder = transplantDue([moved, alreadyThere], DAY);

      await follow([moved]);

      expect(storedAs(reminder)).toMatchObject({
        ...PENDING,
        plantInstanceIds: idsOf([moved, alreadyThere])
      });
    });

    it.each([
      ['the bed that the crop leaves', home],
      ['the bed where it arrives', other]
    ])(
      'leaves to the log entry the plans of a crop and a dead one in %s',
      async (_place, bedOfTheDead) => {
        const moved = movedTo(other);
        const dead = stored(
          PlantInstanceMother.withGrowthStatus(CropGrowthStatus.DEAD, {
            userId: ownerId,
            bedId: bedOfTheDead
          })
        );
        const plans = [DAY, '2026-12-14'].map((day) =>
          transplantDue([moved, dead], day)
        );

        await follow([moved]);

        expect(plans.map((plan) => storedAs(plan)?.status)).toEqual([
          'pending',
          'pending'
        ]);
      }
    );

    it('completes no other type of work', async () => {
      const held = [movedTo(other), movedTo(other)];
      const reminder = reminderFor(held, { scheduledDate: DAY });

      await follow(held);

      expect(storedAs(reminder)).toMatchObject(PENDING);
    });

    it('leaves pending in the new bed a transplant reminder when its crops moved to a seedbed', async () => {
      const held = [movedTo(other), movedTo(other)];
      const reminder = transplantDue(held, DAY);

      await follow(held, true);

      expect(storedAs(reminder)).toMatchObject({
        bedId: other,
        status: 'pending'
      });
    });

    it('completes only the part that went to a garden bed when some went to a seedbed', async () => {
      const toGarden = [movedTo(other), movedTo(other)];
      const toSeedbed = [movedTo(third), movedTo(third)];
      const reminder = transplantDue([...toGarden, ...toSeedbed], DAY);

      await follow([
        ...toGarden.map((crop) => ({ crop, toSeedbed: false })),
        ...toSeedbed.map((crop) => ({ crop, toSeedbed: true }))
      ]);

      expect((await all()).map(({ bedId, status }) => [bedId, status])).toEqual(
        [
          [other, 'completed'],
          [third, 'pending']
        ]
      );
      expect(storedAs(reminder)).toMatchObject({
        bedId: other,
        status: 'completed'
      });
    });

    const prickingOutDue = (
      held: readonly PlantInstance[],
      scheduledDate: string
    ): Reminder => reminderFor(held, { type: 'prickingOut', scheduledDate });

    it.each<[string, () => PlantInstance[]]>([
      [
        'one species',
        () => {
          const plantId = randomPlantId();
          return [
            movedTo(other, [DAY], plantId),
            movedTo(other, [DAY], plantId)
          ];
        }
      ],
      [
        'two species',
        () => [
          movedTo(other, [DAY], randomPlantId()),
          movedTo(other, [DAY], randomPlantId())
        ]
      ]
    ])(
      'completes the due plan to prick out crops of %s and leaves the one due later',
      async (_case, cropsOf) => {
        const held = cropsOf();
        const later = prickingOutDue(held, '2026-12-15');
        const due = prickingOutDue(held, DAY);

        await follow(held, true);

        expect(storedAs(due)).toMatchObject(COMPLETED);
        expect(storedAs(later)).toMatchObject(PENDING);
      }
    );

    it('leaves pending the plans to prick out crops that moved to a garden bed', async () => {
      const held = [movedTo(other), movedTo(other)];
      const plans = [
        prickingOutDue(held, DAY),
        prickingOutDue(held, '2026-12-15')
      ];

      await follow(held);

      for (const plan of plans) {
        expect(storedAs(plan)).toMatchObject(PENDING);
      }
    });

    it('completes no plan to prick out two crops when one of them stays', async () => {
      const [moved, stays] = [movedTo(other), staying()];
      const reminder = prickingOutDue([moved, stays], DAY);

      await follow([moved], true);

      expect(storedAs(reminder)).toMatchObject({
        bedId: home,
        plantInstanceIds: [stays.id],
        status: 'pending'
      });
      expect(await partsOf(reminder)).toEqual([
        expect.objectContaining({
          ...PENDING,
          plantInstanceIds: [moved.id]
        })
      ]);
    });

    it.each<[string, string, string]>([
      ['due that day', DAY, 'completed'],
      ['due later that week', '2026-12-15', 'pending']
    ])(
      'leaves a plan to prick out %s as the second move of the day finds it',
      async (_case, day, status) => {
        const held = [movedTo(other, [DAY, DAY]), movedTo(other, [DAY, DAY])];
        const reminder = prickingOutDue(held, day);

        await follow(held, true);

        expect(storedAs(reminder)?.status).toBe(status);
      }
    );

    it('leaves the plan to prick out one crop to the log entry of the move', async () => {
      const crop = movedTo(other);
      const reminder = prickingOutDue([crop], DAY);

      await follow([crop], true);

      expect(storedAs(reminder)).toMatchObject(PENDING);
    });
  });

  describe('repairing what a move did not see', () => {
    const align = (cropId: string): Promise<number> =>
      service.align({ ownerId, cropId, at: AT });

    it('moves and separates only the reminders left in another bed', async () => {
      const [moved, stays] = [movedTo(other), staying()];
      const left = reminderFor([moved, stays]);
      const placed = reminderFor([moved], { bedId: other });

      await expect(align(moved.id)).resolves.toBe(1);

      expect(storedAs(left)?.plantInstanceIds).toEqual([stays.id]);
      expect(await partsOf(left, placed)).toEqual([
        expect.objectContaining({ bedId: other, plantInstanceIds: [moved.id] })
      ]);
      expect(storedAs(placed)).toEqual(placed.toPrimitives());
    });

    it('loads no set when every reminder is with its crop', async () => {
      const moved = movedTo(other);
      reminderFor([moved, movedTo(other)], { bedId: other });

      await expect(align(moved.id)).resolves.toBe(0);

      expect(crops.ownedByIdsQueries).toEqual([
        { ids: [moved.id], userId: ownerId }
      ]);
      reminders.assertUpdateNotCalled();
    });

    it('moves a due transplant and leaves it pending', async () => {
      const held = [movedTo(other), movedTo(other)];
      const reminder = reminderFor(held, {
        type: 'transplant',
        scheduledDate: DAY
      });

      await align(held[0]!.id);

      expect(storedAs(reminder)).toMatchObject({
        bedId: other,
        status: 'pending'
      });
    });

    it('does nothing for a crop that is not stored', async () => {
      await expect(align(PlantInstanceMother.create().id)).resolves.toBe(0);

      reminders.assertFindPendingForCropsNotCalled();
    });
  });
});
