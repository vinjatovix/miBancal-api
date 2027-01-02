import { LogEntryComposer } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/LogEntryComposer.js';
import type { RecordCultivationLogEntryInput } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/interfaces/RecordCultivationLogEntryInput.js';
import { rejectedArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { AnomalyRepositoryMock } from '../../../Anomalies/__mocks__/AnomalyRepositoryMock.js';
import { AnomalyScenarios } from '../../../Anomalies/domain/mothers/AnomalyScenarios.js';
import { GardenInputRepositoryMock } from '../../../GardenInputs/__mocks__/GardenInputRepositoryMock.js';
import { GardenInputMother } from '../../../GardenInputs/domain/mothers/GardenInputMother.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

const { ANOMALY_SLUG, GARDEN_INPUT_SLUG } = CultivationLogEntryMother;
const NOW = new Date('2026-12-10T18:20:00.000Z');

describe('LogEntryComposer', () => {
  let garden: SharedGarden;
  let gardenInputRepository: GardenInputRepositoryMock;
  let composer: LogEntryComposer;

  beforeEach(() => {
    garden = new SharedGarden();
    gardenInputRepository = new GardenInputRepositoryMock();
    const anomalyRepository = new AnomalyRepositoryMock();
    anomalyRepository.addToStorage(
      AnomalyScenarios.domainDeleted({ slug: ANOMALY_SLUG })
    );
    composer = new LogEntryComposer({
      bedRepository: garden.bedRepository,
      locationRepository: garden.locationRepository,
      gardenAccess: garden.gardenAccess,
      plantRepository: new PlantRepositoryMock(),
      gardenInputRepository,
      anomalyRepository
    });
  });

  const treatment = (): RecordCultivationLogEntryInput =>
    CultivationLogEntryMother.input(
      { type: 'treatment', scope: 'bed' },
      {
        userId: garden.owner.id,
        bedId: garden.addBed(garden.shared).id
      }
    );

  const holdsGardenInput = (status: 'active' | 'deleted'): void => {
    gardenInputRepository.addToStorage(
      GardenInputMother.domainBase({
        slug: GARDEN_INPUT_SLUG,
        ...(status === 'deleted' && { status, deletedAt: NOW })
      })
    );
  };

  it.each([
    ['nothing was planned against it', {}],
    ['another one was planned', { plannedAnomalySlug: 'downy-mildew' }]
  ])('refuses a retired anomaly when %s', async (_label, options) => {
    holdsGardenInput('active');

    const errors = await rejectedArgumentErrorsOf(
      composer.compose(treatment(), NOW, options)
    );

    expect(Object.keys(errors)).toEqual(['details.anomalySlug']);
  });

  it('accepts a retired anomaly that the work was planned against', async () => {
    holdsGardenInput('active');

    const work = await composer.compose(treatment(), NOW, {
      plannedAnomalySlug: ANOMALY_SLUG
    });

    expect(work.reported.work.anomalySlug).toBe(ANOMALY_SLUG);
    expect(work.anomalyCategory).toBeDefined();
  });

  it.each([{}, { plannedAnomalySlug: ANOMALY_SLUG }])(
    'refuses a retired garden input with the options %j',
    async (options) => {
      holdsGardenInput('deleted');

      const errors = await rejectedArgumentErrorsOf(
        composer.compose(treatment(), NOW, options)
      );

      expect(Object.keys(errors)).toEqual(['details.product.gardenInputSlug']);
    }
  );
});
