import { anomalyInputMapper } from '../../../../../src/Contexts/Agro/Anomalies/mappers/anomalyInputMapper.js';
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
});
