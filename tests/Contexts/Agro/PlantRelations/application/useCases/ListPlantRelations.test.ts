import type {
  PlantRelationReadView,
  PlantSummaryView
} from '../../../../../../src/Contexts/Agro/PlantRelations/application/queries/index.js';
import { ListPlantRelations } from '../../../../../../src/Contexts/Agro/PlantRelations/application/useCases/ListPlantRelations.js';
import { deriveGenus } from '../../../../../../src/Contexts/Agro/PlantRelations/application/useCases/resolveAppliesTo.js';
import type { PlantRelationFilter } from '../../../../../../src/Contexts/Agro/PlantRelations/domain/entities/types/PlantRelationFilter.js';
import type { PlantReadView } from '../../../../../../src/Contexts/Agro/Plants/application/queries/index.js';
import { PlantReadRepositoryMock } from '../../../Plants/__mocks__/PlantReadRepositoryMock.js';
import { PlantReadViewMother } from '../../../Plants/application/queries/PlantReadViewMother.js';
import { PlantRelationFamilySummaryReaderMock } from '../../__mocks__/PlantRelationFamilySummaryReaderMock.js';
import { PlantRelationReadRepositoryMock } from '../../__mocks__/PlantRelationReadRepositoryMock.js';
import { PlantSummaryReaderMock } from '../../__mocks__/PlantSummaryReaderMock.js';

describe('ListPlantRelations', () => {
  let readRepository: PlantRelationReadRepositoryMock;
  let summaryReader: PlantSummaryReaderMock;
  let familyReader: PlantRelationFamilySummaryReaderMock;
  let plantReadRepository: PlantReadRepositoryMock;
  let useCase: ListPlantRelations;

  const sampleView: PlantRelationReadView = {
    id: '0192e201-0000-7000-8000-000000000001',
    source: {
      scope: 'plant',
      value: '0192e200-0000-7000-8000-000000000001'
    },
    target: {
      scope: 'plant',
      value: '0192e200-0000-7000-8000-000000000002'
    },
    sourcePlantId: '0192e200-0000-7000-8000-000000000001',
    targetPlantId: '0192e200-0000-7000-8000-000000000002',
    type: 'beneficial',
    mechanism: 'pest_repellent',
    strength: 4,
    proximity: { minDistanceCm: 0, maxDistanceCm: 50 },
    reason: 'Repels pests',
    metadata: {
      createdAt: new Date('2026-10-28T12:00:00.000Z'),
      createdBy: 'system',
      updatedAt: new Date('2026-10-28T12:00:00.000Z'),
      updatedBy: 'system'
    },
    version: 0
  };

  const sampleSourceSummary: PlantSummaryView = {
    id: sampleView.sourcePlantId!,
    slug: 'tomate-slug',
    name: { primary: 'tomate' },
    scientificName: 'solanum lycopersicum',
    image: { url: 'https://example.com/tomato.jpg' }
  };

  const sampleTargetSummary: PlantSummaryView = {
    id: sampleView.targetPlantId!,
    slug: 'albahaca-slug',
    name: { primary: 'albahaca' },
    scientificName: 'ocimum basilicum',
    image: null
  };

  beforeEach(() => {
    readRepository = new PlantRelationReadRepositoryMock();
    summaryReader = new PlantSummaryReaderMock();
    familyReader = new PlantRelationFamilySummaryReaderMock();
    plantReadRepository = new PlantReadRepositoryMock();
    useCase = new ListPlantRelations({
      plantRelationReadRepository: readRepository,
      plantSummaryReader: summaryReader,
      familySummaryReader: familyReader,
      plantReadRepository
    });
  });

  it('should call findAll without options when dto is undefined', async () => {
    readRepository.populate([sampleView]);

    const result = await useCase.execute();

    expect(result.data).toEqual([sampleView]);
    expect(result.pagination.totalItems).toBe(1);
    readRepository.assertFindAllHasBeenCalled();
    summaryReader.assertNotCalled();
  });

  it('should forward query options to read repository findAll', async () => {
    readRepository.populate([sampleView]);
    const query = {
      filter: { type: { eq: 'beneficial' as const } },
      pagination: { page: 1, limit: 10 }
    };

    const result = await useCase.execute({ query });

    expect(result.data).toEqual([sampleView]);
    expect(readRepository.findAllMock).toHaveBeenCalledWith(query);
  });

  it('should forward scoped query filters to read repository', async () => {
    readRepository.populate([sampleView]);
    const query = {
      filter: {
        sourceScope: { eq: 'plant' as const },
        targetScope: { eq: 'plant' as const },
        genus: { eq: 'Solanum' }
      },
      pagination: { page: 1, limit: 10 }
    };

    const result = await useCase.execute({ query });

    expect(readRepository.findAllMock).toHaveBeenCalledWith(query);
    expect(result.data).toBeDefined();
  });

  it('should embed sourcePlant and targetPlant when include is present in query options', async () => {
    readRepository.populate([sampleView]);
    summaryReader.add(sampleSourceSummary, sampleTargetSummary);
    const query = {
      include: ['sourcePlant', 'targetPlant'] as const,
      pagination: { page: 1, limit: 10 }
    };

    const result = await useCase.execute({ query });

    expect(result.data).toEqual([
      {
        ...sampleView,
        sourcePlant: sampleSourceSummary,
        targetPlant: sampleTargetSummary
      }
    ]);
  });

  it('should embed family summaries for family-scope sides when requested', async () => {
    const familyId = '0192e100-0000-7000-8000-000000000009';
    const familyView: PlantRelationReadView = {
      ...sampleView,
      source: { scope: 'family', value: familyId },
      sourcePlantId: undefined
    };
    readRepository.populate([familyView]);
    familyReader.add({ id: familyId, name: 'Solanaceae', slug: 'solanaceae' });

    const result = await useCase.execute({
      query: { include: ['sourceFamily'] }
    });

    expect(result.data[0]).toMatchObject({
      sourceFamily: { id: familyId, name: 'Solanaceae', slug: 'solanaceae' }
    });
    familyReader.assertFindByIdHasBeenCalledWith(familyId);
  });

  describe('relations that apply to one plant (eq)', () => {
    it('resolves the plant into its plant, genus and family coordinates, stripping the raw filter', async () => {
      const plant = PlantReadViewMother.tomato();
      plantReadRepository.addToStorage(plant);
      const familyId = plant.identity.family as string;
      const genus = deriveGenus(plant.identity.scientificName)!;
      readRepository.populate([sampleView]);

      await useCase.execute({
        query: {
          filter: { appliesToPlantId: { eq: plant.id } },
          pagination: { page: 1, limit: 10 }
        }
      });

      plantReadRepository.assertFindTaxonomiesByIdsHasBeenCalledOnceWith([
        plant.id
      ]);
      expect(readRepository.findAllMock).toHaveBeenCalledWith({
        pagination: { page: 1, limit: 10 },
        filter: {
          appliesTo: {
            plantIds: [plant.id],
            genera: [genus],
            familyIds: [familyId]
          }
        }
      });
    });

    it('matches the plant and broadcast tiers when the plant is unknown', async () => {
      const unknownId = '0192e200-0000-7000-8000-0000000000ff';
      readRepository.populate([sampleView]);

      await useCase.execute({
        query: { filter: { appliesToPlantId: { eq: unknownId } } }
      });

      expect(readRepository.findAllMock).toHaveBeenCalledWith({
        filter: {
          appliesTo: { plantIds: [unknownId], genera: [], familyIds: [] }
        }
      });
    });
  });

  describe('relations that apply to several plants (in)', () => {
    const withScientificName = (
      view: PlantReadView,
      scientificName: string
    ): PlantReadView => ({
      ...view,
      identity: { ...view.identity, scientificName }
    });

    it('resolves every plant with one taxonomy read and passes the union of their coordinates', async () => {
      const tomato = PlantReadViewMother.tomato();
      const eggplant = withScientificName(
        PlantReadViewMother.ofFamily(tomato.identity.family as string),
        'solanum melongena'
      );
      const onionFamilyId = '0192e100-0000-7000-8000-000000000007';
      const onion = withScientificName(
        PlantReadViewMother.ofFamily(onionFamilyId),
        'allium cepa'
      );
      [tomato, eggplant, onion].forEach((plant) =>
        plantReadRepository.addToStorage(plant)
      );
      readRepository.populate([sampleView]);

      await useCase.execute({
        query: {
          filter: {
            appliesToPlantId: {
              in: [tomato.id.toUpperCase(), eggplant.id, onion.id, tomato.id]
            }
          }
        }
      });

      const plantIds = [tomato.id, eggplant.id, onion.id];
      plantReadRepository.assertFindTaxonomiesByIdsHasBeenCalledOnceWith(
        plantIds
      );
      const [[{ filter }]] = readRepository.findAllMock.mock.calls as [
        [{ filter: PlantRelationFilter }]
      ];
      expect(filter.appliesTo?.plantIds).toEqual(plantIds);
      expect(filter.appliesTo?.genera).toEqual(
        expect.arrayContaining(['Solanum', 'Allium'])
      );
      expect(filter.appliesTo?.genera).toHaveLength(2);
      expect(filter.appliesTo?.familyIds).toEqual([
        tomato.identity.family,
        onionFamilyId
      ]);
      expect(filter).not.toHaveProperty('appliesToPlantId');
    });

    it('keeps an id the taxonomy read does not return in the plant tier only', async () => {
      const tomato = PlantReadViewMother.tomato();
      plantReadRepository.addToStorage(tomato);
      const unknownId = '0192e200-0000-7000-8000-0000000000ff';
      readRepository.populate([sampleView]);

      await useCase.execute({
        query: { filter: { appliesToPlantId: { in: [tomato.id, unknownId] } } }
      });

      expect(readRepository.findAllMock).toHaveBeenCalledWith({
        filter: {
          appliesTo: {
            plantIds: [tomato.id, unknownId],
            genera: [deriveGenus(tomato.identity.scientificName)],
            familyIds: [tomato.identity.family]
          }
        }
      });
    });

    it('adds only the plant and its family when no genus can be derived', async () => {
      const hybrid = withScientificName(
        PlantReadViewMother.ofFamily('0192e100-0000-7000-8000-000000000009'),
        '× citrofortunella microcarpa'
      );
      plantReadRepository.addToStorage(hybrid);
      readRepository.populate([sampleView]);

      await useCase.execute({
        query: { filter: { appliesToPlantId: { in: [hybrid.id] } } }
      });

      expect(readRepository.findAllMock).toHaveBeenCalledWith({
        filter: {
          appliesTo: {
            plantIds: [hybrid.id],
            genera: [],
            familyIds: ['0192e100-0000-7000-8000-000000000009']
          }
        }
      });
    });

    it.each([
      ['several ids', 2],
      ['a single id', 1]
    ])(
      'returns the relations without appliesVia or role for %s',
      async (_label, count) => {
        const tomato = PlantReadViewMother.tomato();
        plantReadRepository.addToStorage(tomato);
        readRepository.populate([
          {
            ...sampleView,
            source: { scope: 'plant', value: tomato.id },
            target: { scope: 'all' }
          }
        ]);
        const ids = [tomato.id, '0192e200-0000-7000-8000-0000000000ff'].slice(
          0,
          count
        );

        const result = await useCase.execute({
          query: { filter: { appliesToPlantId: { in: ids } } }
        });

        expect(result.data).toHaveLength(1);
        expect(result.data[0]).not.toHaveProperty('appliesVia');
        expect(result.data[0]).not.toHaveProperty('role');
      }
    );

    it('forwards every other listing option unchanged', async () => {
      const tomato = PlantReadViewMother.tomato();
      plantReadRepository.addToStorage(tomato);
      readRepository.populate([{ ...sampleView, target: { scope: 'all' } }]);
      summaryReader.add(sampleSourceSummary, sampleTargetSummary);

      const result = await useCase.execute({
        query: {
          filter: {
            appliesToPlantId: { in: [tomato.id] },
            type: { eq: 'beneficial' },
            mechanism: { eq: 'pest_repellent' }
          },
          sort: { strength: 'desc' },
          pagination: { page: 1, limit: 5 },
          fields: ['type', 'strength'],
          include: ['sourcePlant']
        }
      });

      expect(readRepository.findAllMock).toHaveBeenCalledWith({
        filter: {
          type: { eq: 'beneficial' },
          mechanism: { eq: 'pest_repellent' },
          appliesTo: {
            plantIds: [tomato.id],
            genera: [deriveGenus(tomato.identity.scientificName)],
            familyIds: [tomato.identity.family]
          }
        },
        sort: { strength: 'desc' },
        pagination: { page: 1, limit: 5 },
        fields: ['type', 'strength']
      });
      expect(result.data[0]).toMatchObject({
        sourcePlant: sampleSourceSummary
      });
    });
  });

  it('annotates each relation with the matching tier and side', async () => {
    const plant = PlantReadViewMother.tomato();
    plantReadRepository.addToStorage(plant);
    const genus = deriveGenus(plant.identity.scientificName)!;
    const familyId = plant.identity.family as string;
    const other = '0192e200-0000-7000-8000-0000000000aa';

    const base = {
      type: 'beneficial' as const,
      mechanism: 'pest_repellent' as const,
      strength: 3,
      proximity: { minDistanceCm: 0, maxDistanceCm: null },
      reason: 'because',
      metadata: {
        createdAt: new Date('2026-10-28T12:00:00.000Z'),
        createdBy: 'system',
        updatedAt: new Date('2026-10-28T12:00:00.000Z'),
        updatedBy: 'system'
      },
      version: 0
    };
    const asPlantSource: PlantRelationReadView = {
      ...base,
      id: '0192e201-0000-7000-8000-0000000000a1',
      source: { scope: 'plant', value: plant.id },
      target: { scope: 'plant', value: other }
    };
    const asGenusSource: PlantRelationReadView = {
      ...base,
      id: '0192e201-0000-7000-8000-0000000000a2',
      source: { scope: 'genus', value: genus },
      target: { scope: 'plant', value: other }
    };
    const asFamilyTarget: PlantRelationReadView = {
      ...base,
      id: '0192e201-0000-7000-8000-0000000000a3',
      source: { scope: 'plant', value: other },
      target: { scope: 'family', value: familyId }
    };
    const asBroadcast: PlantRelationReadView = {
      ...base,
      id: '0192e201-0000-7000-8000-0000000000a4',
      source: { scope: 'genus', value: 'Trifolium' },
      target: { scope: 'all' }
    };
    readRepository.populate([
      asPlantSource,
      asGenusSource,
      asFamilyTarget,
      asBroadcast
    ]);

    const result = await useCase.execute({
      query: { filter: { appliesToPlantId: { eq: plant.id } } }
    });

    const byId = new Map(result.data.map((view) => [view.id, view]));
    expect(byId.get(asPlantSource.id)).toMatchObject({
      appliesVia: 'plant',
      role: 'source'
    });
    expect(byId.get(asGenusSource.id)).toMatchObject({
      appliesVia: 'genus',
      role: 'source'
    });
    expect(byId.get(asFamilyTarget.id)).toMatchObject({
      appliesVia: 'family',
      role: 'target'
    });
    expect(byId.get(asBroadcast.id)).toMatchObject({
      appliesVia: 'all',
      role: 'target'
    });
  });
});
