import { asClass } from 'awilix';
import type { Binary } from 'mongodb';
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
});
