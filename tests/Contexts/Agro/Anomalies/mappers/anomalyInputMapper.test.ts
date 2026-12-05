import { anomalyInputMapper } from '../../../../../src/Contexts/Agro/Anomalies/mappers/anomalyInputMapper.js';
import { PestEmergenceMother } from '../domain/emergence/PestEmergenceMother.js';
import { FavourableConditionsMother } from '../domain/favourableConditions/FavourableConditionsMother.js';
import { AnomalyRemedyMother } from '../domain/mothers/AnomalyRemedyMother.js';
import { AnomalyScenarios } from '../domain/mothers/AnomalyScenarios.js';

const USER = 'curator';

describe('anomalyInputMapper', () => {
  it('builds an active aggregate from a create DTO', () => {
    const dto = AnomalyScenarios.createDtoBase();

    const anomaly = anomalyInputMapper.fromCreateDto(dto, USER);

    expect(anomaly.idValue).toBe(dto.id);
    expect(anomaly.slug).toBe(dto.slug);
    expect(anomaly.category).toBe(dto.category);
    expect(anomaly.metadata.toPrimitives().createdBy).toBe(USER);
    expect(anomaly.version).toBe(0);
  });

  it('maps only defined changes, keeping null as a clear', () => {
    const changes = anomalyInputMapper.toChanges({
      idOrSlug: 'pulgon',
      name: 'Áfido',
      description: null,
      symptoms: ['A']
    });

    expect(changes).toEqual({
      name: 'Áfido',
      description: null,
      symptoms: ['A']
    });
    expect(changes).not.toHaveProperty('idOrSlug');
  });

  it('carries the remedies of a create DTO', () => {
    const dto = AnomalyScenarios.createDtoBase({
      remedies: AnomalyRemedyMother.mildiuList()
    });

    const anomaly = anomalyInputMapper.fromCreateDto(dto, USER);

    expect(anomaly.remedies).toStrictEqual(AnomalyRemedyMother.mildiuList());
  });

  it.each([
    { label: 'a list', remedies: AnomalyRemedyMother.mildiuList() },
    { label: 'null', remedies: null }
  ])('carries remedies sent as $label in the changes', ({ remedies }) => {
    const changes = anomalyInputMapper.toChanges({
      idOrSlug: 'mildiu',
      remedies
    });

    expect(changes).toStrictEqual({ remedies });
  });

  it('has no remedies key in the changes when remedies is omitted', () => {
    const changes = anomalyInputMapper.toChanges({
      idOrSlug: 'mildiu',
      name: 'Mildiu'
    });

    expect(changes).not.toHaveProperty('remedies');
  });

  it('carries the emergence model of a create DTO', () => {
    const emergence = PestEmergenceMother.complete();
    const dto = AnomalyScenarios.createDtoBase({ emergence });

    const anomaly = anomalyInputMapper.fromCreateDto(dto, USER);

    expect(anomaly.emergence).toStrictEqual(emergence);
  });

  it.each([
    { label: 'an object', emergence: PestEmergenceMother.clearingSources() },
    { label: 'null', emergence: null }
  ])('carries emergence sent as $label in the changes', ({ emergence }) => {
    const changes = anomalyInputMapper.toChanges({
      idOrSlug: 'mosca',
      emergence
    });

    expect(changes).toStrictEqual({ emergence });
  });

  it('has no emergence key in the changes when emergence is omitted', () => {
    const changes = anomalyInputMapper.toChanges({
      idOrSlug: 'mosca',
      name: 'Mosca'
    });

    expect(changes).not.toHaveProperty('emergence');
  });

  it('carries the favourable conditions of a create DTO', () => {
    const favourableConditions = FavourableConditionsMother.fullyStated();
    const dto = AnomalyScenarios.createDtoBase({
      category: 'disease',
      favourableConditions
    });

    const anomaly = anomalyInputMapper.fromCreateDto(dto, USER);

    expect(anomaly.favourableConditions).toStrictEqual(favourableConditions);
  });

  it.each([
    {
      label: 'an object',
      favourableConditions: FavourableConditionsMother.clearingHumidity()
    },
    { label: 'null', favourableConditions: null }
  ])(
    'carries favourable conditions sent as $label in the changes',
    ({ favourableConditions }) => {
      const changes = anomalyInputMapper.toChanges({
        idOrSlug: 'mildiu',
        favourableConditions
      });

      expect(changes).toStrictEqual({ favourableConditions });
    }
  );

  it('has no favourable conditions key in the changes when they are omitted', () => {
    const changes = anomalyInputMapper.toChanges({
      idOrSlug: 'mildiu',
      name: 'Mildiu'
    });

    expect(changes).not.toHaveProperty('favourableConditions');
  });
});
