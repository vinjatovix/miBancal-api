import { Anomaly } from '../../../../../src/Contexts/Agro/Anomalies/domain/entities/Anomaly.js';
import { anomalyDomainMapper } from '../../../../../src/Contexts/Agro/Anomalies/mappers/anomalyDomainMapper.js';
import { PestEmergenceMother } from '../domain/emergence/PestEmergenceMother.js';
import { AnomalyRemedyMother } from '../domain/mothers/AnomalyRemedyMother.js';
import { AnomalyScenarios } from '../domain/mothers/AnomalyScenarios.js';
import { InfectionCriteriaMother } from '../domain/weatherRisk/InfectionCriteriaMother.js';
import { RiskSeasonMother } from '../domain/weatherRisk/RiskSeasonMother.js';

describe('anomalyDomainMapper', () => {
  it('rebuilds an Anomaly from primitives (round-trip)', () => {
    const primitives = AnomalyScenarios.primitivesBase();

    const anomaly = anomalyDomainMapper.fromPrimitives(primitives);

    expect(anomaly).toBeInstanceOf(Anomaly);
    expect(anomalyDomainMapper.toPrimitives(anomaly)).toEqual(primitives);
  });

  it('omits empty optional guidance from primitives', () => {
    const anomaly = AnomalyScenarios.domainBase({
      symptoms: [],
      naturalEnemies: []
    });

    const primitives = anomalyDomainMapper.toPrimitives(anomaly);

    expect(primitives).not.toHaveProperty('symptoms');
    expect(primitives).not.toHaveProperty('naturalEnemies');
    expect(primitives).not.toHaveProperty('deletedAt');
  });

  it('serialises deletedAt as an ISO string for a deleted anomaly', () => {
    const anomaly = AnomalyScenarios.domainDeleted();

    const primitives = anomalyDomainMapper.toPrimitives(anomaly);

    expect(typeof primitives.deletedAt).toBe('string');
    expect(primitives.status).toBe('DELETED');
  });

  it('round-trips remedies, placed right after confusedWith', () => {
    const primitives = AnomalyScenarios.primitivesBase({
      confusedWith: ['oidio'],
      remedies: AnomalyRemedyMother.mildiuList()
    });

    const back = anomalyDomainMapper.toPrimitives(
      anomalyDomainMapper.fromPrimitives(primitives)
    );

    expect(back).toStrictEqual(primitives);
    const keys = Object.keys(back);
    expect(keys.indexOf('remedies')).toBe(keys.indexOf('confusedWith') + 1);
  });

  it('round-trips an emergence model', () => {
    const emergence = PestEmergenceMother.withAllPoints();
    const primitives = anomalyDomainMapper.toPrimitives(
      AnomalyScenarios.withEmergence(emergence)
    );

    const rebuilt = anomalyDomainMapper.fromPrimitives(primitives);

    expect(primitives.emergence).toStrictEqual(emergence);
    expect(anomalyDomainMapper.toPrimitives(rebuilt)).toStrictEqual(primitives);
  });

  it('round-trips the risk season and infection criteria', () => {
    const primitives = anomalyDomainMapper.toPrimitives(
      AnomalyScenarios.diseaseWithInfectionCriteria()
    );

    const rebuilt = anomalyDomainMapper.fromPrimitives(primitives);

    expect(primitives.riskSeason).toStrictEqual(RiskSeasonMother.summer());
    expect(primitives.infectionCriteria).toStrictEqual(
      InfectionCriteriaMother.hutton()
    );
    expect(anomalyDomainMapper.toPrimitives(rebuilt)).toStrictEqual(primitives);
  });

  it.each(['remedies', 'emergence', 'riskSeason', 'infectionCriteria'])(
    'has no %s key for an anomaly without it',
    (key) => {
      const primitives = anomalyDomainMapper.toPrimitives(
        AnomalyScenarios.domainBase()
      );

      expect(primitives).not.toHaveProperty(key);
    }
  );
});
