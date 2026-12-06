import { anomalyResponseSchema } from '../../../../../src/apps/agroApi/controllers/Anomalies/responseSchemas.js';
import { toAnomalyReadView } from '../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/anomalyReadViewMapper.js';
import { PestEmergenceMother } from '../../../../Contexts/Agro/Anomalies/domain/emergence/PestEmergenceMother.js';
import { FavourableConditionsMother } from '../../../../Contexts/Agro/Anomalies/domain/favourableConditions/FavourableConditionsMother.js';
import { AnomalyScenarios } from '../../../../Contexts/Agro/Anomalies/domain/mothers/AnomalyScenarios.js';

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

  it('keeps the favourable conditions with all their keys', () => {
    const favourableConditions = FavourableConditionsMother.fullyStated();
    const view = toAnomalyReadView(
      AnomalyScenarios.storedBase({ category: 'disease', favourableConditions })
    );

    expect(
      anomalyResponseSchema.parse(view).favourableConditions
    ).toStrictEqual(favourableConditions);
  });

  it('answers an anomaly without a model exactly as it is read', () => {
    const view = toAnomalyReadView(AnomalyScenarios.storedBase());

    expect(anomalyResponseSchema.parse(view)).toStrictEqual(view);
  });
});
