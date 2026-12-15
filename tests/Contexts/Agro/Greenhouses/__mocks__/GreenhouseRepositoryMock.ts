import type { Greenhouse } from '../../../../../src/Contexts/Agro/Greenhouses/domain/entities/Greenhouse.js';
import type { GreenhousePrimitives } from '../../../../../src/Contexts/Agro/Greenhouses/domain/entities/types/GreenhousePrimitives.js';
import type {
  GreenhouseListOptions,
  GreenhouseRepository
} from '../../../../../src/Contexts/Agro/Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import { greenhouseDomainMapper } from '../../../../../src/Contexts/Agro/Greenhouses/mappers/greenhouseDomainMapper.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { PaginatedResult } from '../../../../../src/shared/domain/query/interfaces/PaginatedResult.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';
import { BaseMongoCrudRepositoryMock } from '../../__mocks__/BaseMongoCrudRepositoryMock.js';

export class GreenhouseRepositoryMock
  extends BaseMongoCrudRepositoryMock<Greenhouse, GreenhousePrimitives>
  implements GreenhouseRepository
{
  private readonly listMock = jest.fn();
  public canvasStateCalls: Greenhouse[][] = [];

  create(greenhouse: Greenhouse): Promise<void> {
    if (this.storage.has(greenhouse.id)) {
      return Promise.reject(
        new DomainConflictException(
          `Greenhouse already exists: ${greenhouse.id}`
        )
      );
    }

    return this.save(greenhouse);
  }

  findOwnedActiveById(
    id: string,
    locationId: string,
    userId: string
  ): Promise<Nullable<Greenhouse>> {
    const greenhouse = this.activeIn(locationId, userId).find(
      (candidate) => candidate.id === id
    );

    return Promise.resolve(greenhouse ?? null);
  }

  findActiveByLocation(
    locationId: string,
    userId: string
  ): Promise<Greenhouse[]> {
    return Promise.resolve(this.activeIn(locationId, userId));
  }

  findActiveByLocationPaginated(
    locationId: string,
    userId: string,
    options: GreenhouseListOptions
  ): Promise<PaginatedResult<Greenhouse>> {
    this.listMock(locationId, userId, options);
    const data = this.activeIn(locationId, userId);

    return Promise.resolve({
      data,
      pagination: { totalItems: data.length, page: 1, limit: 25, totalPages: 1 }
    });
  }

  findAllOwnedBy(userId: string): Promise<Greenhouse[]> {
    return Promise.resolve(
      this.copies().filter((greenhouse) => greenhouse.userId === userId)
    );
  }

  findExistingIds(ids: string[]): Promise<string[]> {
    return Promise.resolve(ids.filter((id) => this.storage.has(id)));
  }

  updateCanvasStates(greenhouses: readonly Greenhouse[]): Promise<void> {
    this.canvasStateCalls.push([...greenhouses]);

    for (const greenhouse of greenhouses) {
      const primitives = this.toPrimitives(greenhouse);
      primitives.version += 1;
      this.addToStorage(this.toDomain(primitives));
    }
    return Promise.resolve();
  }

  assertListCalledWith(
    locationId: string,
    userId: string,
    options: GreenhouseListOptions
  ): void {
    expect(this.listMock).toHaveBeenCalledWith(locationId, userId, options);
  }

  protected toDomain(primitives: GreenhousePrimitives): Greenhouse {
    return greenhouseDomainMapper.fromPrimitives(primitives);
  }

  protected toPrimitives(entity: Greenhouse): GreenhousePrimitives {
    return greenhouseDomainMapper.toPrimitives(entity);
  }

  protected entityName(): string {
    return 'Greenhouse';
  }

  protected isActive(greenhouse: Greenhouse): boolean {
    return !greenhouse.isDeleted();
  }

  private copies(): Greenhouse[] {
    return Array.from(this.storage.values(), (greenhouse) =>
      this.toDomain(this.toPrimitives(greenhouse))
    );
  }

  private activeIn(locationId: string, userId: string): Greenhouse[] {
    return this.copies().filter(
      (greenhouse) =>
        this.isActive(greenhouse) &&
        greenhouse.locationId === locationId &&
        greenhouse.userId === userId
    );
  }
}
