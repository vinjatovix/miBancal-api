import type {
  PlantCatalogNames,
  PlantField,
  PlantReadRepository,
  PlantReadView,
  PlantSparseView,
  PlantSummary,
  PlantTaxonomy
} from '../../../../../src/Contexts/Agro/Plants/application/queries/index.js';
import type { PlantFilter } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantFilter.js';
import type { PaginatedResult } from '../../../../../src/shared/domain/query/interfaces/PaginatedResult.js';
import type {
  QueryOptions,
  ReadOptions
} from '../../../../../src/shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';
import { PlantReadViewMother } from '../application/queries/PlantReadViewMother.js';

/**
 * In-memory read port: returns stored views as they are, like storage, or only
 * `id` and the requested fields when the read has a fieldset.
 */
export class PlantReadRepositoryMock implements PlantReadRepository {
  private readonly findByIdMock = jest.fn();
  private readonly findActiveByIdMock = jest.fn();
  private readonly findBySlugMock = jest.fn();
  private readonly findActiveBySlugMock = jest.fn();
  private readonly findAllMock = jest.fn();
  private readonly findSummariesByIdsMock = jest.fn();
  private readonly findTaxonomiesByIdsMock = jest.fn();
  private readonly storage = new Map<string, PlantReadView>();
  private readonly slugIndex = new Map<string, PlantReadView>();

  findById(
    id: string,
    options: ReadOptions<PlantField> = {}
  ): Promise<Nullable<PlantSparseView>> {
    this.findByIdMock(id, options);

    const view = this.storage.get(id);

    return Promise.resolve(view ? this.select(view, options) : null);
  }

  findActiveById(
    id: string,
    options: ReadOptions<PlantField> = {}
  ): Promise<Nullable<PlantSparseView>> {
    this.findActiveByIdMock(id, options);

    const view = this.storage.get(id);

    return Promise.resolve(
      view && view.status !== 'DELETED' ? this.select(view, options) : null
    );
  }

  findBySlug(
    slug: string,
    options: ReadOptions<PlantField> = {}
  ): Promise<Nullable<PlantSparseView>> {
    this.findBySlugMock(slug, options);

    const view = this.slugIndex.get(slug);

    return Promise.resolve(view ? this.select(view, options) : null);
  }

  findActiveBySlug(
    slug: string,
    options: ReadOptions<PlantField> = {}
  ): Promise<Nullable<PlantSparseView>> {
    this.findActiveBySlugMock(slug, options);

    const view = this.slugIndex.get(slug);

    return Promise.resolve(
      view && view.status !== 'DELETED' ? this.select(view, options) : null
    );
  }

  findAll(
    options?: Omit<QueryOptions<PlantFilter, PlantField>, 'include'>
  ): Promise<PaginatedResult<PlantSparseView>> {
    this.findAllMock(options);

    const data = [...this.storage.values()].map((view) =>
      this.select(view, options ?? {})
    );

    return Promise.resolve({
      data,
      pagination: {
        page: 1,
        limit: data.length || 1,
        totalPages: data.length > 0 ? 1 : 0,
        totalItems: data.length
      }
    });
  }

  findSummariesByIds(ids: readonly string[]): Promise<readonly PlantSummary[]> {
    this.findSummariesByIdsMock(ids);

    const idSet = new Set(ids);
    const result: PlantSummary[] = [];

    for (const view of this.storage.values()) {
      if (idSet.has(view.id) && view.status !== 'DELETED') {
        result.push({
          id: view.id,
          slug: view.slug ?? '',
          name: {
            primary: view.identity.name.primary,
            ...(view.identity.name.aliases && {
              aliases: view.identity.name.aliases
            })
          },
          scientificName: view.identity.scientificName,
          image: view.image
            ? {
                url: view.image.url,
                ...(view.image.title && { title: view.image.title }),
                ...(view.image.source && { source: view.image.source })
              }
            : null
        });
      }
    }

    return Promise.resolve(result);
  }

  findTaxonomiesByIds(
    ids: readonly string[]
  ): Promise<readonly PlantTaxonomy[]> {
    this.findTaxonomiesByIdsMock(ids);

    const idSet = new Set(ids);

    return Promise.resolve(
      [...this.storage.values()]
        .filter((view) => idSet.has(view.id) && view.status !== 'DELETED')
        .map(({ id, identity }) => ({
          id,
          scientificName: identity.scientificName,
          ...(typeof identity.family === 'string' && {
            familyId: identity.family
          })
        }))
    );
  }

  findNamesByIds(
    ids: readonly string[]
  ): Promise<readonly PlantCatalogNames[]> {
    const idSet = new Set(ids);

    return Promise.resolve(
      [...this.storage.values()]
        .filter((view) => idSet.has(view.id))
        .map(({ id, identity }) => ({
          id,
          name: identity.name.primary,
          scientificName: identity.scientificName
        }))
    );
  }

  private select(
    view: PlantReadView,
    { fields }: ReadOptions<PlantField>
  ): PlantSparseView {
    return fields === undefined
      ? view
      : PlantReadViewMother.sparse(view, fields);
  }

  /* ---------- helpers ---------- */

  addToStorage(view: PlantReadView): void {
    this.storage.set(view.id, view);
    if (view.slug) this.slugIndex.set(view.slug, view);
  }

  /* ---------- assertions ---------- */

  assertFindByIdHasBeenCalledWith(id: string, options: unknown = {}): void {
    expect(this.findByIdMock).toHaveBeenCalledWith(id, options);
  }

  assertFindByIdNotCalled(): void {
    expect(this.findByIdMock).not.toHaveBeenCalled();
  }

  assertFindActiveByIdHasBeenCalledWith(
    id: string,
    options: unknown = {}
  ): void {
    expect(this.findActiveByIdMock).toHaveBeenCalledWith(id, options);
  }

  assertFindActiveByIdNotCalled(): void {
    expect(this.findActiveByIdMock).not.toHaveBeenCalled();
  }

  assertFindBySlugHasBeenCalledWith(slug: string, options: unknown = {}): void {
    expect(this.findBySlugMock).toHaveBeenCalledWith(slug, options);
  }

  assertFindActiveBySlugHasBeenCalledWith(
    slug: string,
    options: unknown = {}
  ): void {
    expect(this.findActiveBySlugMock).toHaveBeenCalledWith(slug, options);
  }

  assertFindAllHasBeenCalledWith(options: unknown): void {
    expect(this.findAllMock).toHaveBeenCalledWith(options);
  }

  assertFindTaxonomiesByIdsHasBeenCalledOnceWith(ids: readonly string[]): void {
    expect(this.findTaxonomiesByIdsMock).toHaveBeenCalledTimes(1);
    expect(this.findTaxonomiesByIdsMock).toHaveBeenCalledWith(ids);
  }

  assertFindSummariesByIdsHasBeenCalledWith(ids: readonly string[]): void {
    expect(this.findSummariesByIdsMock).toHaveBeenCalledWith(ids);
  }
}
