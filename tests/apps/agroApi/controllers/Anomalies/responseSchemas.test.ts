import { anomalyResponseSchema } from '../../../../../src/apps/agroApi/controllers/Anomalies/responseSchemas.js';
import { toAnomalyReadView } from '../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/anomalyReadViewMapper.js';
import { PestEmergenceMother } from '../../../../Contexts/Agro/Anomalies/domain/emergence/PestEmergenceMother.js';
import { AnomalyScenarios } from '../../../../Contexts/Agro/Anomalies/domain/mothers/AnomalyScenarios.js';
import { InfectionCriteriaMother } from '../../../../Contexts/Agro/Anomalies/domain/weatherRisk/InfectionCriteriaMother.js';
import { RiskSeasonMother } from '../../../../Contexts/Agro/Anomalies/domain/weatherRisk/RiskSeasonMother.js';

describe('anomalyResponseSchema', () => {
  it('keeps the emergence model with all its keys', () => {
    const emergence = {
      ...PestEmergenceMother.withAllPoints(),
      upperCutoff: 30
    };
    const view = toAnomalyReadView(AnomalyScenarios.storedBase({ emergence }));

    expect(anomalyResponseSchema.parse(view).emergence).toStrictEqual(
      emergence
    );
  });

  it('keeps a model with several flights in order', () => {
    const emergence = PestEmergenceMother.withFlights([
      PestEmergenceMother.closedFlight(100, 150, 200),
      { thresholds: [PestEmergenceMother.startAt(300)] },
      PestEmergenceMother.closedFlight(500, 550, 600)
    ]);
    const view = toAnomalyReadView(AnomalyScenarios.storedBase({ emergence }));

    expect(anomalyResponseSchema.parse(view).emergence).toStrictEqual(
      emergence
    );
  });

  it('refuses a model holding a single list of thresholds instead of flights', () => {
    const { flights, ...rest } = PestEmergenceMother.complete();
    const view = {
      ...toAnomalyReadView(AnomalyScenarios.storedBase()),
      emergence: { ...rest, thresholds: flights[0]?.thresholds }
    };

    expect(anomalyResponseSchema.safeParse(view).success).toBe(false);
  });

  it('keeps the risk season and infection criteria with all their keys', () => {
    const riskSeason = RiskSeasonMother.approximate();
    const infectionCriteria = {
      ...InfectionCriteriaMother.withPrecipitation(2),
      meanTemperature: { min: 12, max: 24 },
      approximate: true as const
    };
    const view = toAnomalyReadView(
      AnomalyScenarios.storedBase({
        category: 'disease',
        riskSeason,
        infectionCriteria
      })
    );

    const parsed = anomalyResponseSchema.parse(view);

    expect(parsed.riskSeason).toStrictEqual(riskSeason);
    expect(parsed.infectionCriteria).toStrictEqual(infectionCriteria);
  });

  it('keeps infection criteria without humid hours', () => {
    const infectionCriteria = InfectionCriteriaMother.rainOnly();
    const view = toAnomalyReadView(
      AnomalyScenarios.storedBase({
        category: 'disease',
        riskSeason: RiskSeasonMother.summer(),
        infectionCriteria
      })
    );

    expect(anomalyResponseSchema.parse(view).infectionCriteria).toStrictEqual(
      infectionCriteria
    );
  });

  it('refuses infection criteria with zero humid hours', () => {
    const view = {
      ...toAnomalyReadView(
        AnomalyScenarios.storedBase({ category: 'disease' })
      ),
      riskSeason: RiskSeasonMother.summer(),
      infectionCriteria: InfectionCriteriaMother.hutton({ humidHours: 0 })
    };

    expect(anomalyResponseSchema.safeParse(view).success).toBe(false);
  });

  it('keeps bands with one bound', () => {
    const riskSeason = RiskSeasonMother.withMinimumOnly(12.8);
    const infectionCriteria = InfectionCriteriaMother.withOpenMeanBand({
      max: 25
    });
    const view = toAnomalyReadView(
      AnomalyScenarios.storedBase({
        category: 'disease',
        riskSeason,
        infectionCriteria
      })
    );

    const parsed = anomalyResponseSchema.parse(view);

    expect(parsed.riskSeason).toStrictEqual(riskSeason);
    expect(parsed.infectionCriteria).toStrictEqual(infectionCriteria);
  });

  it('refuses a band with no bound', () => {
    const view = {
      ...toAnomalyReadView(
        AnomalyScenarios.storedBase({ category: 'disease' })
      ),
      riskSeason: RiskSeasonMother.summer({ meanTemperature: {} })
    };

    expect(anomalyResponseSchema.safeParse(view).success).toBe(false);
  });

  it('has no favourable conditions key', () => {
    expect(anomalyResponseSchema.shape).not.toHaveProperty(
      'favourableConditions'
    );
  });

  it('answers an anomaly without a model exactly as it is read', () => {
    const view = toAnomalyReadView(AnomalyScenarios.storedBase());

    expect(anomalyResponseSchema.parse(view)).toStrictEqual(view);
  });
});
