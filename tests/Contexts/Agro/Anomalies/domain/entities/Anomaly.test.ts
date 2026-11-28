import { createAnomalyId } from '../../../../../../src/Contexts/Agro/Anomalies/domain/AnomalyId.js';
import { Anomaly } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/Anomaly.js';
import type { AnomalyGuidanceChanges } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyGuidanceChanges.js';
import { AnomalyStatus } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyStatus.js';
import { anomalyDomainMapper } from '../../../../../../src/Contexts/Agro/Anomalies/mappers/anomalyDomainMapper.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { random } from '../../../../shared/fixtures/random.js';
import { SupportResourceBuilder } from '../../../shared/domain/supportResource/SupportResourceBuilder.js';
import { PestEmergenceMother } from '../emergence/PestEmergenceMother.js';
import { AnomalyRemedyMother } from '../mothers/AnomalyRemedyMother.js';
import { AnomalyScenarios } from '../mothers/AnomalyScenarios.js';

const USER = 'curator';

const LATER = new Date(Date.now() + 60_000);

const { of: remedy } = AnomalyRemedyMother;

describe('Anomaly aggregate', () => {
  describe('create', () => {
    it('normalises and starts ACTIVE at version 0', () => {
      const anomaly = AnomalyScenarios.domainBase();

      expect(anomaly.status).toBe(AnomalyStatus.ACTIVE);
      expect(anomaly.version).toBe(0);
      expect(anomaly.isDeleted()).toBe(false);
      expect(anomaly.deletedAt).toBeUndefined();
    });

    it('drops blanks and case-insensitive duplicates from guidance lists', () => {
      const anomaly = AnomalyScenarios.domainBase({
        symptoms: ['Curled leaves', 'curled leaves', '  ', 'Honeydew']
      });

      expect(anomaly.symptoms).toEqual(['Curled leaves', 'Honeydew']);
    });

    it('stores an empty optional list as absent', () => {
      const anomaly = AnomalyScenarios.domainBase({ naturalEnemies: [] });

      expect(anomaly.naturalEnemies).toBeUndefined();
    });

    it.each(['fungus', 'weed'])(
      'rejects a category outside the closed set (%s)',
      (category) => {
        expect(() =>
          Anomaly.create({
            id: createAnomalyId(random.uuid()),
            slug: 'pulgon',
            name: 'Pulgón',
            category: category as never,
            metadata: Metadata.create(USER)
          })
        ).toThrow(InvalidArgumentException);
      }
    );

    it.each(['pest', 'disease', 'disorder'] as const)(
      'accepts a valid category (%s)',
      (category) => {
        const anomaly = AnomalyScenarios.domainBase({ category });

        expect(anomaly.category).toBe(category);
      }
    );

    it('rejects a blank required name', () => {
      expect(() => AnomalyScenarios.domainBase({ name: '   ' })).toThrow(
        InvalidArgumentException
      );
    });
  });

  describe('updateGuidance (merge-patch)', () => {
    it('replaces a provided field and keeps omitted ones', () => {
      const anomaly = AnomalyScenarios.domainBase();

      anomaly.updateGuidance({ name: 'Áfido' }, USER);

      expect(anomaly.name).toBe('Áfido');
      expect(anomaly.slug).toBe('pulgon');
    });

    it('clears an optional field with null', () => {
      const anomaly = AnomalyScenarios.domainBase();

      anomaly.updateGuidance({ description: null, treatment: null }, USER);

      expect(anomaly.description).toBeUndefined();
      expect(anomaly.treatment).toBeUndefined();
    });

    it('re-normalises a replaced list', () => {
      const anomaly = AnomalyScenarios.domainBase();

      anomaly.updateGuidance({ symptoms: ['A', 'a', 'B'] }, USER);

      expect(anomaly.symptoms).toEqual(['A', 'B']);
    });

    it('is a no-op when nothing changes (metadata untouched)', () => {
      const anomaly = AnomalyScenarios.domainBase();
      const before = anomaly.metadata.toPrimitives();

      anomaly.updateGuidance({}, USER, new Date(Date.now() + 1000));

      expect(anomaly.metadata.toPrimitives()).toEqual(before);
    });

    it('cannot mutate a deleted anomaly', () => {
      const anomaly = AnomalyScenarios.domainDeleted();

      expect(() => anomaly.updateGuidance({ name: 'x' }, USER)).toThrow(
        DomainConflictException
      );
    });
  });

  describe('markAsDeleted', () => {
    it('moves ACTIVE to DELETED and sets deletedAt', () => {
      const anomaly = AnomalyScenarios.domainBase();
      const at = new Date();

      anomaly.markAsDeleted(USER, at);

      expect(anomaly.status).toBe(AnomalyStatus.DELETED);
      expect(anomaly.isDeleted()).toBe(true);
      expect(anomaly.deletedAt).toEqual(at);
    });

    it('is idempotent on an already deleted anomaly', () => {
      const anomaly = AnomalyScenarios.domainDeleted();
      const previous = anomaly.deletedAt;

      anomaly.markAsDeleted(USER);

      expect(anomaly.deletedAt).toEqual(previous);
    });
  });

  describe('resources', () => {
    it('round-trips a mixed list that carries no image', () => {
      const resources = [
        SupportResourceBuilder.article(),
        SupportResourceBuilder.video()
      ];
      const anomaly = AnomalyScenarios.domainBase({ resources });

      expect(anomaly.resources).toHaveLength(2);
      expect(anomaly.resources?.map((r) => r.type)).toEqual([
        'article',
        'video'
      ]);
    });

    it('round-trips a bare resource with only type and url', () => {
      const bare = SupportResourceBuilder.bare('image');
      const anomaly = AnomalyScenarios.domainBase({ resources: [bare] });

      expect(anomaly.resources).toStrictEqual([bare]);
    });

    it('stores an empty resources list as absent', () => {
      const anomaly = AnomalyScenarios.domainBase({ resources: [] });

      expect(anomaly.resources).toBeUndefined();
    });

    it('rejects a resource with an unrecognised type', () => {
      expect(() =>
        AnomalyScenarios.domainBase({
          // @ts-expect-error invalid resource type on purpose
          resources: [{ type: 'audio', url: 'https://example.org/x' }]
        })
      ).toThrow(InvalidArgumentException);
    });

    it('clears resources with null while keeping confusedWith', () => {
      const anomaly = AnomalyScenarios.domainBase({
        resources: [SupportResourceBuilder.image()],
        confusedWith: ['mildiu']
      });

      anomaly.updateGuidance({ resources: null }, USER);

      expect(anomaly.resources).toBeUndefined();
      expect(anomaly.confusedWith).toStrictEqual(['mildiu']);
    });
  });

  describe('confusedWith', () => {
    it('deduplicates slugs case-insensitively, keeping the first', () => {
      const anomaly = AnomalyScenarios.domainBase({
        confusedWith: ['mildiu', 'Mildiu', 'oidio']
      });

      expect(anomaly.confusedWith).toEqual(['mildiu', 'oidio']);
    });

    it('silently removes the entry own slug without raising', () => {
      const anomaly = AnomalyScenarios.domainBase({
        slug: 'pulgon',
        confusedWith: ['pulgon', 'mildiu']
      });

      expect(anomaly.confusedWith).toEqual(['mildiu']);
    });

    it('stores an all-self confusedWith as absent', () => {
      const anomaly = AnomalyScenarios.domainBase({
        slug: 'pulgon',
        confusedWith: ['Pulgon']
      });

      expect(anomaly.confusedWith).toBeUndefined();
    });

    it('clears resources and confusedWith independently in one update', () => {
      const anomaly = AnomalyScenarios.domainBase({
        resources: [SupportResourceBuilder.image()],
        confusedWith: ['mildiu']
      });

      anomaly.updateGuidance(
        { resources: null, confusedWith: ['oidio'] },
        USER
      );

      expect(anomaly.resources).toBeUndefined();
      expect(anomaly.confusedWith).toStrictEqual(['oidio']);
    });
  });

  describe('remedies', () => {
    it('keeps the order sent and returns purposes as preventive then curative', () => {
      const anomaly = AnomalyScenarios.withRemedies([
        remedy('caldo-bordeles', ['curative']),
        remedy('cola-caballo'),
        remedy('infusion-manzanilla', ['curative', 'preventive'])
      ]);

      expect(anomaly.remedies).toStrictEqual([
        remedy('caldo-bordeles', ['curative']),
        remedy('cola-caballo'),
        remedy('infusion-manzanilla', ['preventive', 'curative'])
      ]);
    });

    it('drops an empty remedies list and an empty purposes set', () => {
      expect(AnomalyScenarios.withRemedies([]).remedies).toBeUndefined();
      expect(
        AnomalyScenarios.withRemedies([remedy('caldo-bordeles', [])]).remedies
      ).toStrictEqual([remedy('caldo-bordeles')]);
    });

    it('has no remedies when none were given', () => {
      expect(AnomalyScenarios.domainBase().remedies).toBeUndefined();
    });

    it.each([
      {
        label: 'a repeated input',
        remedies: [remedy('caldo-bordeles'), remedy('Caldo-Bordeles')],
        key: 'remedies.1.input'
      },
      {
        label: 'a repeated purpose',
        remedies: [remedy('caldo-bordeles', ['curative', 'curative'])],
        key: 'remedies.0.purposes'
      }
    ])('refuses to load $label', ({ remedies, key }) => {
      const errors = invalidArgumentErrorsOf(() =>
        AnomalyScenarios.withRemedies(remedies)
      );

      expect(Object.keys(errors)).toEqual([key]);
    });

    it('replaces the whole list and refreshes the metadata', () => {
      const anomaly = AnomalyScenarios.withRemedies();

      anomaly.updateGuidance(
        { remedies: [remedy('jabon-potasico', ['curative'])] },
        USER,
        LATER
      );

      expect(anomaly.remedies).toStrictEqual([
        remedy('jabon-potasico', ['curative'])
      ]);
      expect(anomaly.metadata.toPrimitives().updatedAt).toEqual(LATER);
    });

    it('clears the list with null and leaves the treatment as it was', () => {
      const anomaly = AnomalyScenarios.withRemedies();
      const treatment = anomaly.treatment;

      anomaly.updateGuidance({ remedies: null }, USER);

      expect(anomaly.remedies).toBeUndefined();
      expect(anomaly.treatment).toStrictEqual(treatment);
    });

    it.each([
      { label: 'nothing is sent', changes: {} },
      { label: 'another field changes', changes: { name: 'Mildiu velloso' } }
    ])('keeps the stored list when $label', ({ changes }) => {
      const anomaly = AnomalyScenarios.withRemedies();

      anomaly.updateGuidance(changes, USER);

      expect(anomaly.remedies).toStrictEqual(AnomalyRemedyMother.mildiuList());
    });

    it.each([
      {
        label: 'the stored list is sent again',
        remedies: AnomalyRemedyMother.mildiuList()
      },
      {
        label: 'only the purposes come in another order',
        remedies: [
          remedy('caldo-bordeles', ['curative']),
          remedy('cola-caballo', ['curative']),
          remedy('infusion-manzanilla', ['curative', 'preventive'])
        ]
      }
    ])('is not a change when $label', ({ remedies }) => {
      const anomaly = AnomalyScenarios.withRemedies();
      const before = anomaly.metadata.toPrimitives();

      anomaly.updateGuidance({ remedies }, USER, LATER);

      expect(anomaly.metadata.toPrimitives()).toEqual(before);
    });

    it('is a change when the same inputs come in another order', () => {
      const anomaly = AnomalyScenarios.withRemedies();
      const reordered = [...AnomalyRemedyMother.mildiuList()].reverse();

      anomaly.updateGuidance({ remedies: reordered }, USER, LATER);

      expect(anomaly.remedies).toStrictEqual(reordered);
      expect(anomaly.metadata.toPrimitives().updatedAt).toEqual(LATER);
    });

    it.each([
      {
        label: 'a repeated input',
        remedies: [remedy('jabon-potasico'), remedy('jabon-potasico')],
        key: 'remedies.1.input'
      },
      {
        label: 'a repeated purpose',
        remedies: [remedy('jabon-potasico', ['preventive', 'preventive'])],
        key: 'remedies.0.purposes'
      }
    ])('refuses $label and stays as it was', ({ remedies, key }) => {
      const anomaly = AnomalyScenarios.withRemedies();
      const before = anomaly.metadata.toPrimitives();

      const errors = invalidArgumentErrorsOf(() =>
        anomaly.updateGuidance({ remedies }, USER, LATER)
      );

      expect(Object.keys(errors)).toEqual([key]);
      expect(anomaly.remedies).toStrictEqual(AnomalyRemedyMother.mildiuList());
      expect(anomaly.metadata.toPrimitives()).toEqual(before);
    });

    it('refuses any remedy change on a deleted anomaly before checking the list', () => {
      const anomaly = AnomalyScenarios.domainDeleted();

      expect(() =>
        anomaly.updateGuidance(
          { remedies: [remedy('jabon-potasico'), remedy('jabon-potasico')] },
          USER
        )
      ).toThrow(DomainConflictException);
    });
  });

  describe('emergence model', () => {
    const { complete } = PestEmergenceMother;
    const NON_PESTS = ['disease', 'disorder'] as const;

    const pestWithModel = (): Anomaly => AnomalyScenarios.withEmergence();
    const sheetOf = (category: 'pest' | 'disease' | 'disorder'): Anomaly =>
      AnomalyScenarios.domainBase({ category });

    const refusedPaths = (
      anomaly: Anomaly,
      changes: AnomalyGuidanceChanges
    ): string[] =>
      Object.keys(
        invalidArgumentErrorsOf(() =>
          anomaly.updateGuidance(changes, 'other-curator', LATER)
        )
      );

    const assertUntouched = (
      anomaly: Anomaly,
      changes: AnomalyGuidanceChanges
    ): void => {
      const before = anomalyDomainMapper.toPrimitives(anomaly);

      anomaly.updateGuidance(changes, 'other-curator', LATER);

      expect(anomalyDomainMapper.toPrimitives(anomaly)).toStrictEqual(before);
    };

    it('is accepted on a new pest', () => {
      expect(pestWithModel().emergence).toStrictEqual(complete());
    });

    it.each(NON_PESTS)('is refused on a new %s', (category) => {
      const errors = invalidArgumentErrorsOf(() =>
        AnomalyScenarios.withEmergence(complete(), { category })
      );

      expect(Object.keys(errors)).toEqual(['emergence']);
    });

    it('is refused on a loaded non-pest', () => {
      const primitives = AnomalyScenarios.primitivesBase({
        category: 'disease',
        emergence: complete()
      });

      const errors = invalidArgumentErrorsOf(() =>
        anomalyDomainMapper.fromPrimitives(primitives)
      );

      expect(Object.keys(errors)).toEqual(['emergence']);
    });

    it('refuses to load an invalid model', () => {
      const errors = invalidArgumentErrorsOf(() =>
        AnomalyScenarios.withEmergence(complete({ baseTemperature: 99 }))
      );

      expect(Object.keys(errors)).toEqual(['emergence.baseTemperature']);
    });

    it('is added to a pest without one and records the editor', () => {
      const anomaly = sheetOf('pest');

      anomaly.updateGuidance({ emergence: complete() }, 'other-curator', LATER);

      expect(anomaly.emergence).toStrictEqual(complete());
      expect(anomaly.metadata.toPrimitives().updatedBy).toBe('other-curator');
    });

    it('is merged into the stored model of a pest', () => {
      const anomaly = pestWithModel();

      anomaly.updateGuidance(
        { emergence: { baseTemperature: 6 } },
        'other-curator',
        LATER
      );

      expect(anomaly.emergence).toStrictEqual(complete({ baseTemperature: 6 }));
      expect(anomaly.metadata.toPrimitives().updatedBy).toBe('other-curator');
    });

    it('is kept when an update omits it', () => {
      const anomaly = pestWithModel();

      anomaly.updateGuidance({ name: 'Mosca' }, 'other-curator', LATER);

      expect(anomaly.emergence).toStrictEqual(complete());
    });

    it('is removed with null', () => {
      const anomaly = pestWithModel();

      anomaly.updateGuidance({ emergence: null }, 'other-curator', LATER);

      expect(anomaly.emergence).toBeUndefined();
      expect(anomalyDomainMapper.toPrimitives(anomaly)).not.toHaveProperty(
        'emergence'
      );
    });

    it.each(NON_PESTS)(
      'is refused on a %s even when no category is sent',
      (category) => {
        expect(
          refusedPaths(sheetOf(category), { emergence: complete() })
        ).toEqual(['emergence']);
      }
    );

    it.each(NON_PESTS)(
      'is refused when it comes with a change to %s',
      (category) => {
        expect(
          refusedPaths(pestWithModel(), { category, emergence: complete() })
        ).toEqual(['emergence']);
      }
    );

    it('is refused as not allowed before its completeness is judged', () => {
      expect(
        refusedPaths(sheetOf('disease'), { emergence: { baseTemperature: 5 } })
      ).toEqual(['emergence']);
    });

    it('is refused on a disease even as an empty object', () => {
      expect(refusedPaths(sheetOf('disease'), { emergence: {} })).toEqual([
        'emergence'
      ]);
    });

    it('blocks a category change that would keep it', () => {
      const anomaly = pestWithModel();

      expect(refusedPaths(anomaly, { category: 'disease' })).toEqual([
        'category'
      ]);
      expect(anomaly.category).toBe('pest');
    });

    it.each([
      ['with a stored model', pestWithModel],
      ['without a stored model', (): Anomaly => sheetOf('pest')]
    ])('lets the category change with null %s', (_case, build) => {
      const anomaly = build();

      anomaly.updateGuidance(
        { category: 'disease', emergence: null },
        'other-curator',
        LATER
      );

      expect(anomaly.category).toBe('disease');
      expect(anomaly.emergence).toBeUndefined();
    });

    it('lets a pest without one become a disease', () => {
      const anomaly = sheetOf('pest');

      anomaly.updateGuidance({ category: 'disease' }, 'other-curator', LATER);

      expect(anomaly.category).toBe('disease');
    });

    it('changes nothing when null clears an absent model', () => {
      assertUntouched(sheetOf('pest'), { emergence: null });
    });

    it('changes nothing for an empty object over a stored model', () => {
      assertUntouched(pestWithModel(), { emergence: {} });
    });

    it('changes nothing when the stored model is sent again', () => {
      assertUntouched(pestWithModel(), { emergence: complete() });
    });
  });
});
