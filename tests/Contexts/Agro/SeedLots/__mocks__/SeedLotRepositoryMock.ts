import type { SeedLot } from '../../../../../src/Contexts/Agro/SeedLots/domain/entities/SeedLot.js';
import type {
  SeedLotFilter,
  SeedLotPrimitives
} from '../../../../../src/Contexts/Agro/SeedLots/domain/entities/types/index.js';
import type { SeedLotRepository } from '../../../../../src/Contexts/Agro/SeedLots/domain/repositories/interfaces/SeedLotRepository.js';
import { seedLotDomainMapper } from '../../../../../src/Contexts/Agro/SeedLots/mappers/seedLotDomainMapper.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { PaginatedResult } from '../../../../../src/shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../src/shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';
import { BaseMongoCrudRepositoryMock } from '../../__mocks__/BaseMongoCrudRepositoryMock.js';

export class SeedLotRepositoryMock
  extends BaseMongoCrudRepositoryMock<SeedLot, SeedLotPrimitives>
  implements SeedLotRepository
{
  private readonly findOwnedActiveByIdMock = jest.fn();
  private readonly listOwnedMock = jest.fn();

  create(seedLot: SeedLot): Promise<void> {
    if (this.storage.has(seedLot.id)) {
      return Promise.reject(
        new DomainConflictException(`SeedLot already exists: ${seedLot.id}`)
      );
    }

    return this.save(seedLot);
  }

  findOwnedActiveById(id: string, userId: string): Promise<Nullable<SeedLot>> {
    this.findOwnedActiveByIdMock(id, userId);
    this.readCalls.findOwnedActiveById += 1;

    const seedLot = this.storage.get(id);

    return Promise.resolve(
      seedLot && this.isActive(seedLot) && seedLot.userId === userId
        ? this.toDomain(this.toPrimitives(seedLot))
        : null
    );
  }

  listOwned(
    options: QueryOptions<SeedLotFilter>
  ): Promise<PaginatedResult<SeedLot>> {
    this.listOwnedMock(options);

    const userId = options.filter?.userId.eq;
    const data = Array.from(this.storage.values()).filter(
      (seedLot) => seedLot.userId === userId && this.isActive(seedLot)
    );

    return Promise.resolve({
      data,
      pagination: { totalItems: data.length, page: 1, limit: 25, totalPages: 1 }
    });
  }

  findAllOwnedBy(userId: string): Promise<SeedLot[]> {
    return Promise.resolve(
      Array.from(this.storage.values())
        .filter((seedLot) => seedLot.userId === userId)
        .map((seedLot) => this.toDomain(this.toPrimitives(seedLot)))
    );
  }

  assertListOwnedCalledWith(options: QueryOptions<SeedLotFilter>): void {
    expect(this.listOwnedMock).toHaveBeenCalledWith(options);
  }

  assertFindOwnedActiveByIdCalledWith(id: string, userId: string): void {
    expect(this.findOwnedActiveByIdMock).toHaveBeenCalledWith(id, userId);
  }

  protected toDomain(primitives: SeedLotPrimitives): SeedLot {
    return seedLotDomainMapper.fromPrimitives(primitives);
  }

  protected toPrimitives(entity: SeedLot): SeedLotPrimitives {
    return seedLotDomainMapper.toPrimitives(entity);
  }

  protected entityName(): string {
    return 'SeedLot';
  }

  protected isActive(seedLot: SeedLot): boolean {
    return !seedLot.isDeleted();
  }
}
