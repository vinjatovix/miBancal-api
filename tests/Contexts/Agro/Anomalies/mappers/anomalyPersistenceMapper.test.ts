import { Anomaly } from '../../../../../src/Contexts/Agro/Anomalies/domain/entities/Anomaly.js';
import { AnomalyStatus } from '../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyStatus.js';
import { anomalyDomainMapper } from '../../../../../src/Contexts/Agro/Anomalies/mappers/anomalyDomainMapper.js';
import { anomalyPersistenceMapper } from '../../../../../src/Contexts/Agro/Anomalies/mappers/anomalyPersistenceMapper.js';
import { PestEmergenceMother } from '../domain/emergence/PestEmergenceMother.js';
import { AnomalyRemedyMother } from '../domain/mothers/AnomalyRemedyMother.js';
import { AnomalyScenarios } from '../domain/mothers/AnomalyScenarios.js';
import { InfectionCriteriaMother } from '../domain/weatherRisk/InfectionCriteriaMother.js';
import { RiskSeasonMother } from '../domain/weatherRisk/RiskSeasonMother.js';

describe('anomalyPersistenceMapper', () => {
  it('rebuilds an Anomaly from a Mongo document', () => {
    const document = AnomalyScenarios.mongoBase();

    const anomaly = anomalyPersistenceMapper.fromMongoDocument(document);

    expect(anomaly).toBeInstanceOf(Anomaly);
    expect(anomaly.slug).toBe(document.slug);
    expect(anomaly.category).toBe(document.category);
  });

  it('omits empty optional guidance and the deletedAt of an active anomaly', () => {
    const anomaly = AnomalyScenarios.domainBase({ symptoms: [] });

    const document = anomalyPersistenceMapper.toMongoDocument(anomaly);

    expect(document).not.toHaveProperty('symptoms');
    expect(document).not.toHaveProperty('deletedAt');
  });

  it('keeps deletedAt as a Date for a deleted anomaly', () => {
    const anomaly = AnomalyScenarios.domainDeleted();

    const document = anomalyPersistenceMapper.toMongoDocument(anomaly);

    expect(document.deletedAt).toBeInstanceOf(Date);
    expect(document.status).toBe('DELETED');
  });

  it('hydrates a string deletedAt (soft-delete diff path) as a Date', () => {
    const deletedAt = '2026-01-01T00:00:00.000Z';
    const document = AnomalyScenarios.mongoBase({
      status: AnomalyStatus.DELETED,
      deletedAt
    });

    const anomaly = anomalyPersistenceMapper.fromMongoDocument(document);

    expect(anomaly.deletedAt).toBeInstanceOf(Date);
    expect(anomalyDomainMapper.toPrimitives(anomaly).deletedAt).toBe(deletedAt);
  });

  it('stores remedies right after confusedWith and loads them back', () => {
    const anomaly = AnomalyScenarios.withRemedies(
      AnomalyRemedyMother.mildiuList(),
      { confusedWith: ['oidio'] }
    );

    const document = anomalyPersistenceMapper.toMongoDocument(anomaly);
    const keys = Object.keys(document);

    expect(document.remedies).toStrictEqual(AnomalyRemedyMother.mildiuList());
    expect(keys.indexOf('remedies')).toBe(keys.indexOf('confusedWith') + 1);
    expect(
      anomalyDomainMapper.toPrimitives(
        anomalyPersistenceMapper.fromMongoDocument(document)
      )
    ).toStrictEqual(anomalyDomainMapper.toPrimitives(anomaly));
  });

  it('loads a stored document without remedies as an anomaly without remedies', () => {
    const anomaly = anomalyPersistenceMapper.fromMongoDocument(
      AnomalyScenarios.mongoBase()
    );

    expect(anomaly.remedies).toBeUndefined();
  });

  it('stores an emergence model and loads it back', () => {
    const emergence = PestEmergenceMother.withAllPoints();

    const document = anomalyPersistenceMapper.toMongoDocument(
      AnomalyScenarios.withEmergence(emergence)
    );

    expect(document.emergence).toStrictEqual(emergence);
    expect(
      anomalyPersistenceMapper.fromMongoDocument(document).emergence
    ).toStrictEqual(emergence);
  });

  it('stores the risk season and infection criteria and loads them back', () => {
    const anomaly = AnomalyScenarios.diseaseWithInfectionCriteria();

    const document = anomalyPersistenceMapper.toMongoDocument(anomaly);
    const loaded = anomalyPersistenceMapper.fromMongoDocument(document);

    expect(document.riskSeason).toStrictEqual(RiskSeasonMother.summer());
    expect(document.infectionCriteria).toStrictEqual(
      InfectionCriteriaMother.hutton()
    );
    expect(loaded.riskSeason).toStrictEqual(anomaly.riskSeason);
    expect(loaded.infectionCriteria).toStrictEqual(anomaly.infectionCriteria);
  });

  it.each(['remedies', 'emergence', 'riskSeason', 'infectionCriteria'])(
    'stores no %s key for an anomaly without it',
    (key) => {
      const document = anomalyPersistenceMapper.toMongoDocument(
        AnomalyScenarios.domainBase()
      );

      expect(document).not.toHaveProperty(key);
    }
  );
});
