import { DeleteCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

describe('DeleteCultivationLogEntry', () => {
  let repository: CultivationLogEntryRepositoryMock;
  let useCase: DeleteCultivationLogEntry;

  beforeEach(() => {
    repository = new CultivationLogEntryRepositoryMock();
    useCase = new DeleteCultivationLogEntry({
      cultivationLogEntryRepository: repository
    });
  });

  it('deletes an entry of the gardener', async () => {
    const entry = CultivationLogEntryMother.forBed();
    repository.addToStorage(entry);

    await useCase.execute(entry.id, entry.userId);

    expect(repository.stored()).toEqual([]);
  });

  it('refuses to delete the entry of another gardener as not found', async () => {
    const entry = CultivationLogEntryMother.forBed();
    repository.addToStorage(entry);

    await expect(
      useCase.execute(entry.id, randomUserId())
    ).rejects.toBeInstanceOf(DomainNotFoundException);
    expect(repository.stored()).toEqual([entry]);
  });

  it('refuses to delete a missing entry as not found', async () => {
    await expect(
      useCase.execute(randomCultivationLogEntryId(), randomUserId())
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
