import {
  fullPlantView,
  withoutKeyAt,
  withValueAt
} from '../controllers/Plants/fixtures/plantResponses.js';
import {
  assertMatchesCreatedPlantContract,
  assertMatchesReadPlantContract
} from './fixtures/createdPlantContract.js';

describe('knowledge of a full plant in the published contract', () => {
  it('accepts a created plant with a complete root system', async () => {
    await expect(
      assertMatchesCreatedPlantContract(fullPlantView())
    ).resolves.toBeUndefined();
  });

  it.each([
    'knowledge',
    'knowledge.rootSystem',
    'knowledge.rootSystem.type',
    'knowledge.rootSystem.depthCm',
    'knowledge.rootSystem.spreadCm'
  ])('refuses a created plant without %s', async (path) => {
    await expect(
      assertMatchesCreatedPlantContract(withoutKeyAt(fullPlantView(), path))
    ).rejects.toThrow(path);
  });

  it('refuses a created plant with a null knowledge', async () => {
    await expect(
      assertMatchesCreatedPlantContract(
        withValueAt(fullPlantView(), 'knowledge', null)
      )
    ).rejects.toThrow(/knowledge/);
  });
});

describe('knowledge of a reduced plant in the published contract', () => {
  it('accepts a plant without knowledge', async () => {
    const { id, traits } = fullPlantView();

    await expect(
      assertMatchesReadPlantContract({ id, traits })
    ).resolves.toBeUndefined();
  });

  it('accepts knowledge with a complete root system', async () => {
    const { id, knowledge } = fullPlantView();

    await expect(
      assertMatchesReadPlantContract({ id, knowledge })
    ).resolves.toBeUndefined();
  });

  it('refuses knowledge without a root system', async () => {
    const { id, knowledge } = withoutKeyAt(
      fullPlantView(),
      'knowledge.rootSystem'
    );

    await expect(
      assertMatchesReadPlantContract({ id, knowledge })
    ).rejects.toThrow(/knowledge\.rootSystem/);
  });
});
