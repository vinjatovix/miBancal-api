import { GetCultivationLogEntryById } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../../domain/mothers/CultivationLogEntryMother.js';

describe('GetCultivationLogEntryById', () => {
  let garden: SharedGarden;
  let repository: CultivationLogEntryRepositoryMock;
  let useCase: GetCultivationLogEntryById;

  const stored = (entry: CultivationLogEntry): CultivationLogEntry => {
    repository.addToStorage(entry);
    return entry;
  };

  const ownersMove = (overrides: EntryOverrides): CultivationLogEntry =>
    stored(
      CultivationLogEntryMother.betweenLocations({
        userId: garden.owner.id,
        ...overrides
      })
    );

  beforeEach(() => {
    garden = new SharedGarden();
    repository = new CultivationLogEntryRepositoryMock();
    useCase = new GetCultivationLogEntryById({
      cultivationLogEntryRepository: repository,
      gardenAccess: garden.gardenAccess
    });
  });

  it('gives a whole entry to its owner and to the editor of its location', async () => {
    const entry = stored(
      CultivationLogEntryMother.forBed({
        userId: garden.owner.id,
        locationId: garden.shared.id
      })
    );
    const whole = { kind: 'complete', fields: entry.toPrimitives() };

    expect(await useCase.execute(entry.id, garden.owner.id)).toEqual(whole);
    expect(await useCase.execute(entry.id, garden.editor.id)).toEqual(whole);
  });

  it('gives the editor only the side of a transplant that they can open', async () => {
    const arrival = ownersMove({
      locationId: garden.shared.id,
      originLocationId: garden.unshared.id
    });
    const departure = ownersMove({
      locationId: garden.unshared.id,
      originLocationId: garden.shared.id
    });

    expect(await useCase.execute(arrival.id, garden.editor.id)).toHaveProperty(
      'kind',
      'arrival'
    );
    expect(
      await useCase.execute(departure.id, garden.editor.id)
    ).toHaveProperty('kind', 'departure');
  });

  it('does not find for the editor what happened in another location of the owner or in none', async () => {
    for (const locationId of [garden.unshared.id, null]) {
      const entry = stored(
        CultivationLogEntryMother.forBed({
          userId: garden.owner.id,
          locationId
        })
      );

      await expect(
        useCase.execute(entry.id, garden.editor.id)
      ).rejects.toBeInstanceOf(DomainNotFoundException);
    }
  });

  it('does not find the entry for a stranger or for whoever lost the access', async () => {
    const entry = stored(
      CultivationLogEntryMother.forBed({
        userId: garden.owner.id,
        locationId: garden.shared.id,
        recordedBy: garden.editor.username
      })
    );
    await garden.endAccess();

    for (const { id } of [garden.stranger, garden.editor]) {
      await expect(useCase.execute(entry.id, id)).rejects.toBeInstanceOf(
        DomainNotFoundException
      );
    }
  });

  it('does not find a missing entry', async () => {
    await expect(
      useCase.execute(randomCultivationLogEntryId(), garden.owner.id)
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
