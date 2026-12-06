import { asClass } from 'awilix';
import type { Binary } from 'mongodb';
import type { PestEmergenceChanges } from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import type { Anomaly } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/Anomaly.js';
import type { AnomalyRemedyPrimitives } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyRemedyPrimitives.js';
import type { FavourableConditionsChanges } from '../../../../../../src/Contexts/Agro/Anomalies/domain/favourableConditions/index.js';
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
import { FavourableConditionsMother } from '../../domain/favourableConditions/FavourableConditionsMother.js';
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

    it('rewrites the model when only its flights are replaced', async () => {
      const anomaly = AnomalyScenarios.withEmergence(
        PestEmergenceMother.withAllPoints()
      );
      await repository.save(anomaly);
      const flights = [
        PestEmergenceMother.closedFlight(100, 150, 200),
        PestEmergenceMother.closedFlight(300, 350, 400)
      ];

      await updateAndWrite(anomaly, { flights });

      const stored = await readStored(anomaly.idValue);
      expect(stored?.emergence).toStrictEqual(
        PestEmergenceMother.withFlights(flights)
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
        flights: [PestEmergenceMother.closedFlight()]
      });
    });

    it('stores no emergence key for an anomaly without a model', async () => {
      const anomaly = AnomalyScenarios.domainBase();

      await repository.save(anomaly);

      expect(await readStored(anomaly.idValue)).not.toHaveProperty('emergence');
    });
  });

  describe('favourable conditions', () => {
    const updateAndWrite = async (
      anomaly: Anomaly,
      favourableConditions: FavourableConditionsChanges | null
    ): Promise<void> => {
      const before = anomalyDomainMapper.toPrimitives(anomaly);
      anomaly.updateGuidance({ favourableConditions }, USER);
      const after = anomalyDomainMapper.toPrimitives(anomaly);

      anomaly.syncVersion(await repository.updateWithDiff(before, after));
    };

    const holdsNoNullOrEmptyList = (value: unknown): boolean => {
      if (value === null) return false;
      if (Array.isArray(value)) {
        return value.length > 0 && value.every(holdsNoNullOrEmptyList);
      }
      if (typeof value === 'object') {
        return Object.values(value).every(holdsNoNullOrEmptyList);
      }
      return true;
    };

    const REWRITTEN_KEYS = new Set([
      'favourableConditions',
      'metadata',
      'version'
    ]);

    const withoutRewrittenKeys = (
      document: StoredAnomaly | null
    ): Record<string, unknown> =>
      Object.fromEntries(
        Object.entries(document ?? {}).filter(
          ([key]) => !REWRITTEN_KEYS.has(key)
        )
      );

    const storedWithConditions = async (): Promise<Anomaly> => {
      const anomaly = AnomalyScenarios.diseaseWithFavourableConditions(
        FavourableConditionsMother.fullyStated()
      );
      await repository.save(anomaly);
      return anomaly;
    };

    it('stores the conditions and loads them back', async () => {
      const anomaly = await storedWithConditions();

      const stored = await readStored(anomaly.idValue);
      expect(stored?.favourableConditions).toStrictEqual(
        FavourableConditionsMother.fullyStated()
      );
      const loaded = await repository.findById(anomaly.idValue);
      expect(loaded?.favourableConditions).toStrictEqual(
        FavourableConditionsMother.fullyStated()
      );
    });

    it('rewrites only the conditions when their humidity range is replaced', async () => {
      const anomaly = await storedWithConditions();
      const before = await readStored(anomaly.idValue);

      await updateAndWrite(
        anomaly,
        FavourableConditionsMother.humidityOnly({ max: 90 })
      );

      const stored = await readStored(anomaly.idValue);
      expect(stored?.favourableConditions).toStrictEqual({
        ...FavourableConditionsMother.fullyStated(),
        humidity: { max: 90 }
      });
      expect(stored?.version).toBe(1);
      expect(withoutRewrittenKeys(stored)).toStrictEqual(
        withoutRewrittenKeys(before)
      );
    });

    it('removes the key when the conditions are cleared', async () => {
      const anomaly = await storedWithConditions();

      await updateAndWrite(anomaly, null);

      expect(await readStored(anomaly.idValue)).not.toHaveProperty(
        'favourableConditions'
      );
    });

    it.each([
      ['humidity', FavourableConditionsMother.clearingHumidity()],
      ['wetLeaves', FavourableConditionsMother.clearingWetLeaves()]
    ])('removes only %s when it is cleared', async (key, changes) => {
      const anomaly = await storedWithConditions();

      await updateAndWrite(anomaly, changes);

      const stored = await readStored(anomaly.idValue);
      expect(stored?.favourableConditions).not.toHaveProperty(key);
      expect(stored?.favourableConditions).toMatchObject({
        temperature: { min: 15, max: 25 },
        consecutiveDays: 2
      });
    });

    it('leaves no null or empty list anywhere in the document', async () => {
      const anomaly = await storedWithConditions();

      await updateAndWrite(anomaly, {
        humidity: null,
        wetLeaves: null,
        approximate: false,
        sources: []
      });

      const stored = await readStored(anomaly.idValue);
      expect(stored?.favourableConditions).toStrictEqual({
        temperature: { min: 15, max: 25 },
        consecutiveDays: 2
      });
      expect(holdsNoNullOrEmptyList(stored)).toBe(true);
    });
  });
});
