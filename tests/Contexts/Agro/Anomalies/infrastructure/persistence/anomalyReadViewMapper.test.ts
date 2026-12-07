import {
  toAnomalyReadView,
  toAnomalySparseView
} from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/anomalyReadViewMapper.js';
import { anomalyDomainMapper } from '../../../../../../src/Contexts/Agro/Anomalies/mappers/anomalyDomainMapper.js';
import { anomalyPersistenceMapper } from '../../../../../../src/Contexts/Agro/Anomalies/mappers/anomalyPersistenceMapper.js';
import { SupportResourceBuilder } from '../../../shared/domain/supportResource/SupportResourceBuilder.js';
import { PestEmergenceMother } from '../../domain/emergence/PestEmergenceMother.js';
import { AnomalyRemedyMother } from '../../domain/mothers/AnomalyRemedyMother.js';
import { AnomalyScenarios } from '../../domain/mothers/AnomalyScenarios.js';
import { InfectionCriteriaMother } from '../../domain/weatherRisk/InfectionCriteriaMother.js';
import { RiskSeasonMother } from '../../domain/weatherRisk/RiskSeasonMother.js';

describe('anomalyReadViewMapper', () => {
  it('projects the contract fields and omits deletedAt for an active anomaly', () => {
    const view = toAnomalyReadView(AnomalyScenarios.storedBase());

    expect(view.status).toBe('ACTIVE');
    expect(view.slug).toBe('pulgon');
    expect(view.category).toBe('pest');
    expect(view.version).toBe(0);
    expect(view).not.toHaveProperty('deletedAt');
    expect(view.metadata.createdAt).toBeInstanceOf(Date);
  });

  it('exposes deletedAt as an ISO string for a deleted anomaly', () => {
    const deletedAt = new Date();
    const view = toAnomalyReadView(
      AnomalyScenarios.storedBase({ status: 'DELETED', deletedAt })
    );

    expect(view.status).toBe('DELETED');
    expect(view.deletedAt).toBe(deletedAt.toISOString());
  });

  it('surfaces stored resources and confusedWith on the read view', () => {
    const resource = SupportResourceBuilder.image();
    const view = toAnomalyReadView(
      AnomalyScenarios.storedBase({
        resources: [resource],
        confusedWith: ['mildiu']
      })
    );

    expect(view.resources).toStrictEqual([resource]);
    expect(view.confusedWith).toStrictEqual(['mildiu']);
  });

  it('leaves resources and confusedWith absent for a legacy stored doc', () => {
    const view = toAnomalyReadView(AnomalyScenarios.storedBase());

    expect(view).not.toHaveProperty('resources');
    expect(view).not.toHaveProperty('confusedWith');
  });

  it('returns only id and the requested fields for a sparse view', () => {
    const sparse = toAnomalySparseView(AnomalyScenarios.storedBase(), [
      'slug',
      'name'
    ]);

    expect(Object.keys(sparse).sort((a, b) => a.localeCompare(b))).toEqual([
      'id',
      'name',
      'slug'
    ]);
  });

  describe('remedies', () => {
    const withRemedies = () =>
      AnomalyScenarios.storedBase({
        confusedWith: ['oidio'],
        remedies: AnomalyRemedyMother.mildiuList()
      });

    it('reads remedies as plain slugs right after confusedWith', () => {
      const view = toAnomalyReadView(withRemedies());
      const keys = Object.keys(view);

      expect(view.remedies).toStrictEqual(AnomalyRemedyMother.mildiuList());
      expect(keys.indexOf('remedies')).toBe(keys.indexOf('confusedWith') + 1);
    });

    it('returns only id and remedies for a remedies fieldset', () => {
      const document = withRemedies();

      expect(toAnomalySparseView(document, ['remedies'])).toStrictEqual({
        id: toAnomalyReadView(document).id,
        remedies: AnomalyRemedyMother.mildiuList()
      });
    });

    it('has no remedies key for an anomaly without remedies, full or sparse', () => {
      const document = AnomalyScenarios.storedBase();

      expect(toAnomalyReadView(document)).not.toHaveProperty('remedies');
      expect(toAnomalySparseView(document, ['remedies'])).not.toHaveProperty(
        'remedies'
      );
    });

    it('reads the same remedies as the write response for the same document', () => {
      const document = AnomalyScenarios.mongoBase({
        remedies: AnomalyRemedyMother.mildiuList()
      });

      const response = anomalyDomainMapper.toPrimitives(
        anomalyPersistenceMapper.fromMongoDocument(document)
      );

      expect(toAnomalyReadView(document).remedies).toStrictEqual(
        response.remedies
      );
    });
  });

  describe('emergence', () => {
    const emergence = PestEmergenceMother.withAllPoints();

    it('reads the stored model', () => {
      const view = toAnomalyReadView(
        AnomalyScenarios.storedBase({ emergence })
      );

      expect(view.emergence).toStrictEqual(emergence);
    });

    it('returns only id and emergence for an emergence fieldset', () => {
      const sparse = toAnomalySparseView(
        AnomalyScenarios.storedBase({ emergence }),
        ['emergence']
      );

      expect(Object.keys(sparse).sort((a, b) => a.localeCompare(b))).toEqual([
        'emergence',
        'id'
      ]);
    });

    it('has no emergence key for a document without a model, full or sparse', () => {
      const document = AnomalyScenarios.storedBase();

      expect(toAnomalyReadView(document)).not.toHaveProperty('emergence');
      expect(toAnomalySparseView(document, ['emergence'])).not.toHaveProperty(
        'emergence'
      );
    });

    it('reads the same model as the write response for the same document', () => {
      const document = anomalyPersistenceMapper.toMongoDocument(
        AnomalyScenarios.withEmergence(emergence)
      );

      expect(toAnomalyReadView(document).emergence).toStrictEqual(
        anomalyDomainMapper.toPrimitives(
          anomalyPersistenceMapper.fromMongoDocument(document)
        ).emergence
      );
    });
  });

  describe('risk season and infection criteria', () => {
    const riskSeason = RiskSeasonMother.summer();
    const infectionCriteria = InfectionCriteriaMother.hutton();

    it('reads both stored blocks', () => {
      const view = toAnomalyReadView(
        AnomalyScenarios.storedBase({
          category: 'disease',
          riskSeason,
          infectionCriteria
        })
      );

      expect(view.riskSeason).toStrictEqual(riskSeason);
      expect(view.infectionCriteria).toStrictEqual(infectionCriteria);
    });

    it('returns only id and both blocks for their fieldset', () => {
      const sparse = toAnomalySparseView(
        AnomalyScenarios.storedBase({
          category: 'disease',
          riskSeason,
          infectionCriteria
        }),
        ['riskSeason', 'infectionCriteria']
      );

      expect(Object.keys(sparse).sort((a, b) => a.localeCompare(b))).toEqual([
        'id',
        'infectionCriteria',
        'riskSeason'
      ]);
    });

    it('has no weather-risk keys for a document without them, full or sparse', () => {
      const document = AnomalyScenarios.storedBase();
      const sparse = toAnomalySparseView(document, [
        'riskSeason',
        'infectionCriteria'
      ]);

      expect(toAnomalyReadView(document)).not.toHaveProperty('riskSeason');
      expect(toAnomalyReadView(document)).not.toHaveProperty(
        'infectionCriteria'
      );
      expect(sparse).not.toHaveProperty('riskSeason');
      expect(sparse).not.toHaveProperty('infectionCriteria');
    });

    it('reads the same blocks as the write response for the same document', () => {
      const document = anomalyPersistenceMapper.toMongoDocument(
        AnomalyScenarios.diseaseWithInfectionCriteria()
      );
      const written = anomalyDomainMapper.toPrimitives(
        anomalyPersistenceMapper.fromMongoDocument(document)
      );
      const view = toAnomalyReadView(document);

      expect(view.riskSeason).toStrictEqual(written.riskSeason);
      expect(view.infectionCriteria).toStrictEqual(written.infectionCriteria);
    });
  });
});
