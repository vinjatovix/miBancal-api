import { GetCultivationLogEntryById } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

describe('GetCultivationLogEntryById', () => {
  let repository: CultivationLogEntryRepositoryMock;
  let useCase: GetCultivationLogEntryById;

  beforeEach(() => {
    repository = new CultivationLogEntryRepositoryMock();
    useCase = new GetCultivationLogEntryById({
      cultivationLogEntryRepository: repository
    });
  });

  it('gives the entry of the gardener with that id', async () => {
    const entry = CultivationLogEntryMother.forBed();
    repository.addToStorage(entry);
    repository.addToStorage(
      CultivationLogEntryMother.forBed({ userId: entry.userId })
    );

    expect(await useCase.execute(entry.id, entry.userId)).toBe(entry);
  });

  it('does not find the entry of another gardener', async () => {
    const entry = CultivationLogEntryMother.forBed();
    repository.addToStorage(entry);

    await expect(
      useCase.execute(entry.id, randomUserId())
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });

  it('does not find a missing entry', async () => {
    await expect(
      useCase.execute(randomCultivationLogEntryId(), randomUserId())
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
