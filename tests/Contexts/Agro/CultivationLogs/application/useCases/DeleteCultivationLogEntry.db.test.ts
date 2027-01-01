import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import type { DeleteCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConcurrentModificationException,
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { ForcedFailure } from '../../../LocationSharing/fixtures/StoredHandoverGarden.js';
import { storedSharedGarden } from '../../../LocationSharing/fixtures/storedSharedGarden.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';
import {
  pauseNext,
  sowingComponents,
  StoredSowingGarden
} from '../../fixtures/StoredSowingGarden.js';

describe('DeleteCultivationLogEntry with stored entries', () => {
  let context: DbTestContext;
  let useCase: DeleteCultivationLogEntry;

  const store = async (
    ...entries: readonly CultivationLogEntry[]
  ): Promise<void> => {
    const repository = context.container.resolve(
      'cultivationLogEntryRepository'
    );
    for (const entry of entries) await repository.create(entry);
  };

  const deleteAs = (userId: string, id: string): Promise<void> =>
    useCase.execute({
      id,
      userId,
      username: CultivationLogEntryMother.AUTHOR
    });

  const documents = () =>
    context.db.collection('cultivation_log_entries').find().toArray();

  beforeAll(async () => {
    context = await createDbTestContext(sowingComponents());
    useCase = context.container.resolve('deleteCultivationLogEntry');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  it('removes the document of the entry and leaves the other one as it was', async () => {
    const mistaken = CultivationLogEntryMother.forBed();
    const kept = CultivationLogEntryMother.forBed({ userId: mistaken.userId });
    await store(kept);
    const before = await documents();
    await store(mistaken);

    await deleteAs(mistaken.userId, mistaken.id);

    expect(await documents()).toEqual(before);
  });

  it('keeps the entry of another gardener stored', async () => {
    const foreign = CultivationLogEntryMother.forBed();
    await store(foreign);
    const before = await documents();

    await expect(deleteAs(randomUserId(), foreign.id)).rejects.toBeInstanceOf(
      DomainNotFoundException
    );

    expect(await documents()).toEqual(before);
  });

  it('lets an editor delete from the garden of the owner only what they recorded', async () => {
    const { ownerId, editorId, sharedId } = await storedSharedGarden(context);
    const inTheGarden = { userId: ownerId, locationId: sharedId };
    const own = CultivationLogEntryMother.forBed(inTheGarden);
    const ofTheOwner = CultivationLogEntryMother.forBed({
      ...inTheGarden,
      recordedBy: 'garden-owner'
    });
    await store(ofTheOwner);
    const before = await documents();
    await store(own);

    await deleteAs(editorId, own.id);
    await expect(deleteAs(editorId, ofTheOwner.id)).rejects.toBeInstanceOf(
      DomainForbiddenException
    );

    expect(await documents()).toEqual(before);
  });

  it('keeps the arrival of a handover from its author until the owner deletes it', async () => {
    const { ownerId, editorId, sharedId } = await storedSharedGarden(context);
    const arrival = CultivationLogEntryMother.handover('arrival', {
      userId: ownerId,
      locationId: sharedId
    });
    const departure = CultivationLogEntryMother.handover('departure', {
      userId: editorId
    });
    await store(departure);
    const onlyTheDeparture = await documents();
    await store(arrival);
    const both = await documents();

    await expect(deleteAs(editorId, arrival.id)).rejects.toBeInstanceOf(
      DomainForbiddenException
    );
    expect(await documents()).toEqual(both);

    await deleteAs(ownerId, arrival.id);
    expect(await documents()).toEqual(onlyTheDeparture);
  });

  it('deletes an entry about a bed deleted since', async () => {
    const bed = BedFactory.create();
    const entry = CultivationLogEntryMother.forBed({
      userId: bed.userId,
      bedId: bed.id
    });
    await store(entry);
    bed.markAsDeleted('gardener');
    await context.container.resolve<BedRepository>('bedRepository').save(bed);

    await deleteAs(entry.userId, entry.id);

    expect(await documents()).toEqual([]);
  });

  describe('of a sowing', () => {
    const CONFIRMED = { sownHere: true } as const;

    const sownGarden = async () => {
      const garden = await StoredSowingGarden.in(context);
      const bed = await garden.addBed();
      const [sown] = await garden.place(bed, garden.sownItems(1, '2026-06-10'));
      const other = await garden.addCrop(bed, {
        ...(sown && { sownAt: sown.sownAt })
      });
      const [entry] = await garden.sowings();
      if (sown === undefined || entry === undefined) {
        throw new TypeError('The garden has no sowing');
      }

      return { garden, sown, other, entry };
    };

    const confirmedIn = async (garden: StoredSowingGarden) =>
      (await garden.activeCrops()).flatMap(({ id, sownHere }) =>
        sownHere ? [id] : []
      );

    it('takes back also a crop that joined it while it was being deleted', async () => {
      const { garden, other, entry } = await sownGarden();
      const pause = pauseNext(context.container.resolve('unitOfWork'), 'run');
      const deletion = garden.delete(entry);
      await pause.reached;

      await garden.change(other.id, CONFIRMED);
      expect(await garden.sowings()).toHaveLength(1);
      expect(await confirmedIn(garden)).toHaveLength(2);
      pause.resume();
      await deletion;

      expect(await garden.sowings()).toEqual([]);
      expect(await confirmedIn(garden)).toEqual([]);
    });

    it('refuses a confirmation until it ends, which then has a sowing of its own', async () => {
      const { garden, other, entry } = await sownGarden();
      const pause = pauseNext(
        context.container.resolve('plantInstanceRepository'),
        'takeBackSowings'
      );
      const deletion = garden.delete(entry);
      await pause.reached;

      await expect(garden.change(other.id, CONFIRMED)).rejects.toBeInstanceOf(
        DomainConcurrentModificationException
      );
      pause.resume();
      await deletion;
      expect(await confirmedIn(garden)).toEqual([]);
      await garden.change(other.id, CONFIRMED);

      expect(
        (await garden.sowings()).map(({ namedCropIds }) => namedCropIds)
      ).toEqual([[other.id]]);
      expect(await confirmedIn(garden)).toEqual([other.id]);
    });

    it('keeps the entry and the confirmations when it fails', async () => {
      const { garden, entry } = await sownGarden();
      const before = await garden.everythingStored();
      const crops = context.container.resolve('plantInstanceRepository');
      const takeBack = crops.takeBackSowings.bind(crops);
      jest
        .spyOn(crops, 'takeBackSowings')
        .mockImplementation(async (...args) => {
          await takeBack(...args);
          throw new ForcedFailure();
        });

      await expect(garden.delete(entry)).rejects.toBeInstanceOf(ForcedFailure);

      expect(await garden.everythingStored()).toEqual(before);
    });
  });

  it('leaves the crops of a planting as they are, version included', async () => {
    const garden = await StoredSowingGarden.in(context);
    const bed = await garden.addBed();
    await garden.place(bed, garden.boughtItems(2, '2026-06-10'));
    const before = await garden.everythingStored();
    const [planting] = await garden.plantings();

    await garden.delete({ id: planting?.id ?? '' });

    expect(await garden.plantings()).toEqual([]);
    const [beds, crops] = await garden.everythingStored();
    expect([beds, crops]).toEqual(before.slice(0, 2));
  });
});
