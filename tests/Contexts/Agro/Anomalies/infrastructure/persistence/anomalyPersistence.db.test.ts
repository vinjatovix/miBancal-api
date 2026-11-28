import { asClass } from 'awilix';
import type { Binary } from 'mongodb';
import type { PestEmergenceChanges } from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import type { Anomaly } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/Anomaly.js';
import type { AnomalyRemedyPrimitives } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyRemedyPrimitives.js';
import type { AnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/domain/repositories/interfaces/AnomalyRepository.js';
import { MongoAnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyRepository.js';
import { anomalyDomainMapper } from '../../../../../../src/Contexts/Agro/Anomalies/mappers/anomalyDomainMapper.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { SupportResourceBuilder } from '../../../shared/domain/supportResource/SupportResourceBuilder.js';
import { PestEmergenceMother } from '../../domain/emergence/PestEmergenceMother.js';
import { AnomalyRemedyMother } from '../../domain/mothers/AnomalyRemedyMother.js';
import { AnomalyScenarios } from '../../domain/mothers/AnomalyScenarios.js';

const USER = 'curator';

let context: DbTestContext;
let repository: AnomalyRepository;

type StoredAnomaly = { _id: Binary | string } & Record<string, unknown>;

const readStored = (id: string): Promise<StoredAnomaly | null> =>
  context.db
    .collection<StoredAnomaly>('anomalies')
    .findOne({ _id: toMongoId(id) });

describe('Anomaly persistence of resources, confusedWith and remedies', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      anomalyRepository: asClass(MongoAnomalyRepository).singleton()
    });
    repository =
      context.container.resolve<AnomalyRepository>('anomalyRepository');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('persists resources and confusedWith', async () => {
    const anomaly = AnomalyScenarios.domainBase({
      resources: [SupportResourceBuilder.image()],
      confusedWith: ['mildiu']
    });

    await repository.save(anomaly);

    const stored = await readStored(anomaly.idValue);
    expect(stored?.resources).toHaveLength(1);
    expect(stored?.confusedWith).toStrictEqual(['mildiu']);
  });

  it('clears both fields with $unset, leaving no key and no null/[] residue', async () => {
    const anomaly = AnomalyScenarios.domainBase({
      resources: [SupportResourceBuilder.image()],
      confusedWith: ['mildiu']
    });
    await repository.save(anomaly);

    const before = anomalyDomainMapper.toPrimitives(anomaly);
    anomaly.updateGuidance({ resources: null, confusedWith: null }, USER);
    const after = anomalyDomainMapper.toPrimitives(anomaly);

    await repository.updateWithDiff(before, after);

    const stored = await readStored(anomaly.idValue);
    expect(stored).not.toHaveProperty('resources');
    expect(stored).not.toHaveProperty('confusedWith');
  });

  it('stores an empty collection as absent (no key) rather than []', async () => {
    const anomaly = AnomalyScenarios.domainBase({
      confusedWith: ['mildiu']
    });
    await repository.save(anomaly);

    const before = anomalyDomainMapper.toPrimitives(anomaly);
    anomaly.updateGuidance({ confusedWith: [] }, USER);
    const after = anomalyDomainMapper.toPrimitives(anomaly);

    await repository.updateWithDiff(before, after);

    const stored = await readStored(anomaly.idValue);
    expect(stored).not.toHaveProperty('confusedWith');
  });

  describe('remedies', () => {
    const updateAndWrite = async (
      anomaly: Anomaly,
      remedies: AnomalyRemedyPrimitives[] | null
    ): Promise<void> => {
      const before = anomalyDomainMapper.toPrimitives(anomaly);
      anomaly.updateGuidance({ remedies }, USER);
      const after = anomalyDomainMapper.toPrimitives(anomaly);

      anomaly.syncVersion(await repository.updateWithDiff(before, after));
    };

    it('stores the remedies as normalised on save', async () => {
      const anomaly = AnomalyScenarios.withRemedies([
        AnomalyRemedyMother.of(' caldo-bordeles ', ['curative', 'preventive']),
        AnomalyRemedyMother.of('cola-caballo', [])
      ]);

      await repository.save(anomaly);

      const stored = await readStored(anomaly.idValue);
      expect(stored?.remedies).toStrictEqual([
        AnomalyRemedyMother.of('caldo-bordeles', ['preventive', 'curative']),
        AnomalyRemedyMother.of('cola-caballo')
      ]);
    });

    it('stores no remedies key for an anomaly without remedies', async () => {
      const anomaly = AnomalyScenarios.domainBase();

      await repository.save(anomaly);

      expect(await readStored(anomaly.idValue)).not.toHaveProperty('remedies');
    });

    it('stores the whole new list after a replacement', async () => {
      const anomaly = AnomalyScenarios.withRemedies();
      await repository.save(anomaly);
      const replacement = [
        AnomalyRemedyMother.of('jabon-potasico', ['curative']),
        AnomalyRemedyMother.of('caldo-bordeles')
      ];

      await updateAndWrite(anomaly, replacement);

      const stored = await readStored(anomaly.idValue);
      expect(stored?.remedies).toStrictEqual(replacement);
      expect(stored?.version).toBe(1);
    });

    it('removes the key when cleared, never storing null or []', async () => {
      const anomaly = AnomalyScenarios.withRemedies();
      await repository.save(anomaly);

      await updateAndWrite(anomaly, null);

      expect(await readStored(anomaly.idValue)).not.toHaveProperty('remedies');
    });

    it('writes nothing and keeps the version when the stored list is sent again', async () => {
      const anomaly = AnomalyScenarios.withRemedies();
      await repository.save(anomaly);

      await updateAndWrite(anomaly, AnomalyRemedyMother.mildiuList());

      const stored = await readStored(anomaly.idValue);
      expect(stored?.version).toBe(0);
      expect(stored?.remedies).toStrictEqual(AnomalyRemedyMother.mildiuList());
    });
  });

  describe('emergence', () => {
    const updateAndWrite = async (
      anomaly: Anomaly,
      emergence: PestEmergenceChanges | null
    ): Promise<void> => {
      const before = anomalyDomainMapper.toPrimitives(anomaly);
      anomaly.updateGuidance({ emergence }, USER);
      const after = anomalyDomainMapper.toPrimitives(anomaly);

      anomaly.syncVersion(await repository.updateWithDiff(before, after));
    };

    it('stores a model and loads it back', async () => {
      const emergence = PestEmergenceMother.withAllPoints();
      const anomaly = AnomalyScenarios.withEmergence(emergence);

      await repository.save(anomaly);

      const stored = await readStored(anomaly.idValue);
      expect(stored?.emergence).toStrictEqual(emergence);
      const loaded = await repository.findById(anomaly.idValue);
      expect(loaded?.emergence).toStrictEqual(emergence);
    });

    it('rewrites the model when only its thresholds are replaced', async () => {
      const anomaly = AnomalyScenarios.withEmergence(
        PestEmergenceMother.withAllPoints()
      );
      await repository.save(anomaly);
      const thresholds = [PestEmergenceMother.startAt(100)];

      await updateAndWrite(anomaly, { thresholds });

      const stored = await readStored(anomaly.idValue);
      expect(stored?.emergence).toStrictEqual(
        PestEmergenceMother.complete({ thresholds })
      );
      expect(stored?.version).toBe(1);
    });

    it('removes the key when cleared', async () => {
      const anomaly = AnomalyScenarios.withEmergence();
      await repository.save(anomaly);

      await updateAndWrite(anomaly, null);

      expect(await readStored(anomaly.idValue)).not.toHaveProperty('emergence');
    });

    it('removes a cleared cut-off and sources without storing null or []', async () => {
      const anomaly = AnomalyScenarios.withEmergence(
        PestEmergenceMother.withUpperCutoff()
      );
      await repository.save(anomaly);

      await updateAndWrite(anomaly, { upperCutoff: null, sources: [] });

      const stored = await readStored(anomaly.idValue);
      expect(stored?.emergence).toStrictEqual({
        baseTemperature: 5,
        countFrom: { month: 1, day: 1 },
        thresholds: [PestEmergenceMother.startAt()]
      });
    });

    it('stores no emergence key for an anomaly without a model', async () => {
      const anomaly = AnomalyScenarios.domainBase();

      await repository.save(anomaly);

      expect(await readStored(anomaly.idValue)).not.toHaveProperty('emergence');
    });
  });
});
