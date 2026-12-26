import type { PlantKnowledgeChanges } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantKnowledgeChanges.js';
import type { PlantKnowledgePrimitives } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantKnowledgePrimitives.js';
import type { PlantKnowledgeProps } from '../../../../../../src/Contexts/Agro/Plants/domain/value-objects/interfaces/PlantKnowledgeProps.js';
import { PlantKnowledge } from '../../../../../../src/Contexts/Agro/Plants/domain/value-objects/PlantKnowledge.js';
import { plantKnowledgeMapper } from '../../../../../../src/Contexts/Agro/Plants/mappers/plantKnowledgeMapper.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { PlantKnowledgeBuilder } from '../mothers/PlantKnowledgeBuilder.js';
import { PlantResourceBuilder } from '../mothers/PlantResourceBuilder.js';

describe('PlantKnowledge', () => {
  const mockProps = {
    soil: {
      ph: { min: 6, max: 7 },
      availableDepthCm: { min: 20, max: 50 }
    },
    watering: {
      frequency: 'weekly',
      conditions: ['dry']
    },
    light: {
      hoursMin: 6,
      type: 'partial_shade',
      preference: 'morning'
    },
    pruning: [
      {
        type: 'maintenance',
        intensity: 'light',
        seasons: ['spring'],
        frequencyPerYear: 2
      }
    ],
    propagation: {
      methods: {
        cuttings: {
          seasons: ['spring'],
          estimatedTimeWeeks: { min: 2, max: 4 }
        }
      }
    },
    ecology: {
      strategicBenefits: ['pollinator friendly']
    },
    resources: [
      {
        type: 'image',
        url: 'https://example.com/img.jpg',
        title: 'test'
      }
    ],
    notes: ['test note'],
    rootSystem: {
      type: 'taproot',
      depthCm: { min: 10, max: 30 },
      spreadCm: { min: 20, max: 40 }
    }
  };

  it('should expose all properties via getters', () => {
    const knowledge = new PlantKnowledge(
      mockProps as unknown as PlantKnowledgeProps
    );

    expect(knowledge.soil).toBe(mockProps.soil);
    // Sections with required labels are rebuilt with those labels trimmed.
    expect(knowledge.watering).toEqual(mockProps.watering);
    expect(knowledge.light).toEqual(mockProps.light);
    expect(knowledge.pruning).toEqual(mockProps.pruning);
    expect(knowledge.propagation).toBe(mockProps.propagation);
    expect(knowledge.ecology).toBe(mockProps.ecology);
    expect(knowledge.resources).toEqual(mockProps.resources);
    expect(knowledge.notes).toBe(mockProps.notes);
    expect(knowledge.rootSystem).toBe(mockProps.rootSystem);
  });

  it('should preserve reference integrity (no cloning)', () => {
    const knowledge = new PlantKnowledge(
      mockProps as unknown as PlantKnowledgeProps
    );

    expect(knowledge.soil).toBe(mockProps.soil);
  });

  describe('fromPrimitives', () => {
    it('should round-trip through toPrimitives matching plantKnowledgeMapper output', () => {
      const knowledge = PlantKnowledgeBuilder.tomato();
      const mapperPrimitives = plantKnowledgeMapper.toPrimitives(knowledge);

      const reconstructed = PlantKnowledge.fromPrimitives(mapperPrimitives);

      expect(reconstructed.toPrimitives()).toEqual(mapperPrimitives);
    });

    it('should drop a legacy stored watering.amountMm from the output', () => {
      const legacyWatering = {
        frequency: 'weekly' as const,
        amountMm: 500,
        conditions: ['dry']
      };
      const primitives: PlantKnowledgePrimitives = {
        ...PlantKnowledgeBuilder.onlyRootSystem().toPrimitives(),
        watering: legacyWatering
      };

      const knowledge = PlantKnowledge.fromPrimitives(primitives);
      const result = knowledge.toPrimitives();

      expect(result.watering?.frequency).toBe('weekly');
      expect('amountMm' in (result.watering ?? {})).toBe(false);
    });

    it('should reconstruct full knowledge with all sections', () => {
      const original = PlantKnowledgeBuilder.full();
      const primitives = plantKnowledgeMapper.toPrimitives(original);

      const reconstructed = PlantKnowledge.fromPrimitives(primitives);

      expect(reconstructed.soil).toBeDefined();
      expect(reconstructed.rootSystem).toBeDefined();
      expect(reconstructed.watering?.frequency).toBe('weekly');
      expect(reconstructed.light).toBeDefined();
    });
  });

  describe('required root system', () => {
    it.each([undefined, null])('should reject %p as root system', (value) => {
      const incomplete = {
        ...PlantKnowledgeBuilder.full().toPrimitives(),
        rootSystem: value
      } as unknown as PlantKnowledgePrimitives;
      const load = (): PlantKnowledge =>
        PlantKnowledge.fromPrimitives(incomplete);

      expect(load).toThrow(InvalidArgumentException);
      expect(load).toThrow(/knowledge\.rootSystem/);
    });

    it.each(['type', 'depthCm', 'spreadCm'])(
      'should reject a root system without %s',
      (part) => {
        const primitives = PlantKnowledgeBuilder.full().toPrimitives();
        const incomplete = {
          ...primitives,
          rootSystem: { ...primitives.rootSystem, [part]: undefined }
        };
        const load = (): PlantKnowledge =>
          PlantKnowledge.fromPrimitives(incomplete);

        expect(load).toThrow(InvalidArgumentException);
        expect(load).toThrow(`knowledge.rootSystem.${part}`);
      }
    );
  });

  describe('seasons', () => {
    it('should reject a season repeated in a pruning entry', () => {
      const primitives: PlantKnowledgePrimitives = {
        ...PlantKnowledgeBuilder.onlyRootSystem().toPrimitives(),
        pruning: [
          {
            type: 'maintenance',
            intensity: 'light',
            seasons: ['spring', 'spring'],
            frequencyPerYear: 1
          }
        ]
      };

      expect(() => PlantKnowledge.fromPrimitives(primitives)).toThrow(
        /knowledge\.pruning\.0\.seasons/
      );
    });

    it('should reject a season repeated in a propagation method', () => {
      const knowledge = PlantKnowledgeBuilder.full();
      const update = (): PlantKnowledge =>
        knowledge.update({
          propagation: { methods: { seed: { seasons: ['autumn', 'autumn'] } } }
        });

      expect(update).toThrow(InvalidArgumentException);
      expect(update).toThrow(/knowledge\.propagation\.methods\.seed\.seasons/);
    });
  });

  describe('pruning frequency', () => {
    it.each([0, -1, Number.NaN])(
      'should reject a pruning entry with frequencyPerYear %p',
      (frequencyPerYear) => {
        const knowledge = PlantKnowledgeBuilder.full();
        const [entry] = knowledge.toPrimitives().pruning ?? [];
        const update = (): PlantKnowledge =>
          knowledge.update({ pruning: [{ ...entry!, frequencyPerYear }] });

        expect(update).toThrow(InvalidArgumentException);
        expect(update).toThrow(/knowledge\.pruning\.0\.frequencyPerYear/);
      }
    );

    it('should accept a pruning every few years', () => {
      const knowledge = PlantKnowledgeBuilder.full();
      const [entry] = knowledge.toPrimitives().pruning ?? [];

      const updated = knowledge.update({
        pruning: [{ ...entry!, frequencyPerYear: 0.5 }]
      });

      expect(updated.toPrimitives().pruning?.[0]?.frequencyPerYear).toBe(0.5);
    });
  });

  describe('required labels', () => {
    const withLabel = (path: string, label: string): PlantKnowledgeChanges => {
      const [entry] = PlantKnowledgeBuilder.full().toPrimitives().pruning ?? [];
      const changes: Record<string, PlantKnowledgeChanges> = {
        'watering.frequency': { watering: { frequency: label } },
        'light.type': { light: { type: label } },
        'pruning.0.type': { pruning: [{ ...entry!, type: label }] },
        'pruning.0.intensity': { pruning: [{ ...entry!, intensity: label }] }
      };
      return changes[path]!;
    };

    const paths = [
      'watering.frequency',
      'light.type',
      'pruning.0.type',
      'pruning.0.intensity'
    ];

    it.each(paths)('should reject a blank knowledge.%s', (path) => {
      const knowledge = PlantKnowledgeBuilder.full();
      const update = (): PlantKnowledge =>
        knowledge.update(withLabel(path, '   '));

      expect(update).toThrow(InvalidArgumentException);
      expect(update).toThrow(`knowledge.${path}`);
    });

    it.each(paths)('should trim knowledge.%s', (path) => {
      const knowledge = PlantKnowledgeBuilder.full();

      const updated = knowledge.update(withLabel(path, '  label  '));

      expect(updated.toPrimitives()).toHaveProperty(path.split('.'), 'label');
    });
  });

  describe('light hours', () => {
    it.each([-1, 24.5, 25])(
      'should reject hoursMin %p, outside 0 to 24',
      (hoursMin) => {
        const knowledge = PlantKnowledgeBuilder.full();
        const update = (): PlantKnowledge =>
          knowledge.update({ light: { hoursMin } });

        expect(update).toThrow(InvalidArgumentException);
        expect(update).toThrow(/knowledge\.light\.hoursMin/);
      }
    );

    it.each([0, 24])('should accept hoursMin %p', (hoursMin) => {
      const knowledge = PlantKnowledgeBuilder.full();

      const updated = knowledge.update({ light: { hoursMin } });

      expect(updated.light?.hoursMin).toBe(hoursMin);
    });
  });

  describe('ecology', () => {
    it('should leave out a stored ecology without fields', () => {
      const knowledge = PlantKnowledge.fromPrimitives({
        ...PlantKnowledgeBuilder.onlyRootSystem().toPrimitives(),
        ecology: {}
      });

      expect(knowledge.ecology).toBeUndefined();
      expect(knowledge.toPrimitives()).not.toHaveProperty('ecology');
    });
  });

  describe('primaryImage', () => {
    it('should return the first image resource in stored order', () => {
      const first = PlantResourceBuilder.image();
      const knowledge = PlantKnowledgeBuilder.withResources([
        PlantResourceBuilder.video(),
        first,
        PlantResourceBuilder.image()
      ]);

      expect(knowledge.primaryImage()).toEqual({
        url: first.url,
        title: first.title,
        source: first.source
      });
    });

    it('should be null when no resource is an image', () => {
      const knowledge = PlantKnowledgeBuilder.withResources([
        PlantResourceBuilder.video(),
        PlantResourceBuilder.article()
      ]);

      expect(knowledge.primaryImage()).toBeNull();
    });

    it('should be null without resources', () => {
      expect(PlantKnowledgeBuilder.onlyRootSystem().primaryImage()).toBeNull();
    });

    it('should leave out the title and source the resource lacks', () => {
      const bare = PlantResourceBuilder.bareImage();
      const image = PlantKnowledgeBuilder.withResources([bare]).primaryImage();

      expect(image).toEqual({ url: bare.url });
      expect(image).not.toHaveProperty('title');
      expect(image).not.toHaveProperty('source');
    });

    it('should never copy the type or the tags', () => {
      const image = PlantKnowledgeBuilder.withResources([
        PlantResourceBuilder.image({ tags: ['fruit'] })
      ]).primaryImage();

      expect(image).not.toHaveProperty('type');
      expect(image).not.toHaveProperty('tags');
    });
  });

  describe('update', () => {
    it('should not modify the original instance', () => {
      const knowledge = PlantKnowledgeBuilder.tomato();
      const before = knowledge.toPrimitives();

      const changes: PlantKnowledgeChanges = {
        ecology: { strategicBenefits: ['new benefit'] }
      };
      knowledge.update(changes);

      expect(knowledge.toPrimitives()).toEqual(before);
    });

    describe('soil', () => {
      it('should merge individual range fields keeping existing values', () => {
        const knowledge = PlantKnowledgeBuilder.full();
        const original = knowledge.toPrimitives();

        const result = knowledge.update({ soil: { ph: { min: 5 } } });

        expect(result.toPrimitives().soil?.ph.min).toBe(5);
        expect(result.toPrimitives().soil?.ph.max).toBe(original.soil!.ph.max);
        expect(result.toPrimitives().soil?.availableDepthCm).toEqual(
          original.soil!.availableDepthCm
        );
      });

      it('should build soil from changes when absent in current knowledge', () => {
        const knowledge = PlantKnowledgeBuilder.onlyRootSystem();

        const result = knowledge.update({
          soil: {
            ph: { min: 6, max: 7 },
            availableDepthCm: { min: 20, max: 50 }
          }
        });

        expect(result.toPrimitives().soil?.ph).toEqual({ min: 6, max: 7 });
        expect(result.toPrimitives().soil?.availableDepthCm).toEqual({
          min: 20,
          max: 50
        });
      });

      it('should reject a partial soil when absent in current knowledge', () => {
        const knowledge = PlantKnowledgeBuilder.onlyRootSystem();

        expect(() => knowledge.update({ soil: { ph: { min: 6 } } })).toThrow(
          InvalidArgumentException
        );
        expect(() => knowledge.update({ soil: { ph: { min: 6 } } })).toThrow(
          /knowledge\.soil\.ph/
        );
      });
    });

    describe('rootSystem', () => {
      it('should replace the type and merge range fields', () => {
        const knowledge = PlantKnowledgeBuilder.full();
        const original = knowledge.toPrimitives();

        const result = knowledge.update({
          rootSystem: { type: 'taproot', depthCm: { max: 100 } }
        });

        expect(result.toPrimitives().rootSystem.type).toBe('taproot');
        expect(result.toPrimitives().rootSystem.depthCm.max).toBe(100);
        expect(result.toPrimitives().rootSystem.depthCm.min).toBe(
          original.rootSystem.depthCm.min
        );
      });

      it.each([
        ['type', { type: 'taproot' }],
        ['depthCm', { depthCm: { min: 25, max: 90 } }],
        ['spreadCm', { spreadCm: { min: 35, max: 95 } }]
      ])(
        'should keep the other parts when only %s changes',
        (_part, change) => {
          const knowledge = PlantKnowledgeBuilder.full();

          const result = knowledge.update({ rootSystem: change });

          expect(result.toPrimitives().rootSystem).toEqual({
            ...knowledge.toPrimitives().rootSystem,
            ...change
          });
        }
      );

      it('should not change when other knowledge is updated', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge.update({
          notes: ['new note'],
          soil: { ph: { min: 5 } },
          watering: null
        });

        expect(result.toPrimitives().rootSystem).toEqual(
          knowledge.toPrimitives().rootSystem
        );
      });
    });

    describe('watering', () => {
      it('should merge watering field by field', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge.update({
          watering: { frequency: 'daily', conditions: ['drought'] }
        });

        expect(result.toPrimitives().watering?.frequency).toBe('daily');
        expect(result.toPrimitives().watering?.conditions).toEqual(['drought']);
      });

      it('should keep frequency when only conditions are given', () => {
        const knowledge = PlantKnowledgeBuilder.full();
        const original = knowledge.toPrimitives();

        const result = knowledge.update({
          watering: { conditions: ['drought'] }
        });

        expect(result.toPrimitives().watering?.frequency).toBe(
          original.watering!.frequency
        );
      });

      it('should require frequency when watering is absent in current', () => {
        const knowledge = PlantKnowledgeBuilder.onlyRootSystem();

        expect(() =>
          knowledge.update({ watering: { conditions: ['drought'] } })
        ).toThrow(/knowledge\.watering\.frequency/);
      });
    });

    describe('light', () => {
      it('should merge light key by key', () => {
        const knowledge = PlantKnowledgeBuilder.full();
        const original = knowledge.toPrimitives();

        const result = knowledge.update({ light: { preference: 'morning' } });

        expect(result.toPrimitives().light).toEqual({
          ...original.light,
          preference: 'morning'
        });
      });

      it.each([
        ['hoursMin', { type: 'full_sun' }],
        ['type', { hoursMin: 6 }]
      ])(
        'should require %s when light is absent in current',
        (missing, light) => {
          const update = (): PlantKnowledge =>
            PlantKnowledgeBuilder.onlyRootSystem().update({ light });

          expect(update).toThrow(InvalidArgumentException);
          expect(update).toThrow(`knowledge.light.${missing}`);
        }
      );
    });

    describe('propagation', () => {
      it('should merge method keys and replace bestPractices list', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge.update({
          propagation: {
            methods: {
              seed: { bestPractices: ['new practice'] }
            }
          }
        });

        expect(
          result.toPrimitives().propagation?.methods.seed?.bestPractices
        ).toEqual(['new practice']);
      });

      it('should merge estimatedTimeWeeks as a range', () => {
        const knowledge = PlantKnowledgeBuilder.full().update({
          propagation: {
            methods: { seed: { estimatedTimeWeeks: { min: 2, max: 6 } } }
          }
        });

        const result = knowledge.update({
          propagation: {
            methods: {
              seed: { estimatedTimeWeeks: { min: 1 } }
            }
          }
        });

        expect(
          result.toPrimitives().propagation?.methods.seed?.estimatedTimeWeeks
        ).toEqual({ min: 1, max: 6 });
      });

      it('should add a new propagation method key', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge.update({
          propagation: {
            methods: {
              cutting: {
                seasons: ['spring'],
                bestPractices: ['keep moist']
              }
            }
          }
        });

        expect(
          result.toPrimitives().propagation?.methods.cutting
        ).toBeDefined();
        expect(result.toPrimitives().propagation?.methods.seed).toBeDefined();
      });

      it('should reject a partial estimatedTimeWeeks on a new method key', () => {
        const knowledge = PlantKnowledgeBuilder.full();
        const update = (): PlantKnowledge =>
          knowledge.update({
            propagation: {
              methods: { cutting: { estimatedTimeWeeks: { min: 2 } } }
            }
          });

        expect(update).toThrow(InvalidArgumentException);
        expect(update).toThrow(
          /knowledge\.propagation\.methods\.cutting\.estimatedTimeWeeks/
        );
      });

      it('should keep propagation when the changes carry no method', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge.update({ propagation: {} });

        expect(result.toPrimitives().propagation).toEqual(
          knowledge.toPrimitives().propagation
        );
      });
    });

    describe('empty sections', () => {
      it('should not create propagation or ecology from empty changes', () => {
        const knowledge = PlantKnowledgeBuilder.onlyRootSystem();

        const result = knowledge.update({
          propagation: { methods: {} },
          ecology: {}
        });

        expect(result.toPrimitives()).toEqual(knowledge.toPrimitives());
      });

      it('should keep ecology when the changes carry no field', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge.update({ ecology: {} });

        expect(result.toPrimitives().ecology).toEqual(
          knowledge.toPrimitives().ecology
        );
      });
    });

    describe('list sections', () => {
      it('should replace ecology.strategicBenefits list', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge.update({
          ecology: { strategicBenefits: ['new benefit'] }
        });

        expect(result.toPrimitives().ecology?.strategicBenefits).toEqual([
          'new benefit'
        ]);
      });

      it('should replace pruning list', () => {
        const knowledge = PlantKnowledgeBuilder.full();
        const newPruning = [
          {
            type: 'rejuvenation' as const,
            intensity: 'hard' as const,
            seasons: ['spring' as const],
            frequencyPerYear: 1
          }
        ];

        const result = knowledge.update({ pruning: newPruning });

        expect(result.toPrimitives().pruning).toEqual(newPruning);
      });

      it('should replace notes list', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge.update({ notes: ['new note'] });

        expect(result.toPrimitives().notes).toEqual(['new note']);
      });
    });

    describe('null removals', () => {
      it.each([
        ['watering', { watering: null }],
        ['pruning', { pruning: null }],
        ['ecology', { ecology: null }],
        ['resources', { resources: null }],
        ['notes', { notes: null }]
      ] satisfies Array<
        [keyof PlantKnowledgePrimitives, PlantKnowledgeChanges]
      >)('should remove %s on null', (section, changes) => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge.update(changes).toPrimitives();

        expect(result).not.toHaveProperty(section);
        expect(result.soil).toEqual(knowledge.toPrimitives().soil);
      });

      it('should remove optional fields inside a section on null', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge
          .update({
            watering: { conditions: null },
            light: { preference: null },
            ecology: { strategicBenefits: null }
          })
          .toPrimitives();

        expect(result.watering).not.toHaveProperty('conditions');
        expect(result.watering?.frequency).toBe(
          knowledge.toPrimitives().watering?.frequency
        );
        expect(result.light).not.toHaveProperty('preference');
      });

      it('should remove the ecology when its last field is removed', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge
          .update({ ecology: { strategicBenefits: null } })
          .toPrimitives();

        expect(result).not.toHaveProperty('ecology');
      });

      it('should remove a propagation method on null and keep the others', () => {
        const knowledge = PlantKnowledgeBuilder.full().update({
          propagation: { methods: { division: { seasons: ['autumn'] } } }
        });

        const result = knowledge
          .update({ propagation: { methods: { seed: null } } })
          .toPrimitives();

        expect(result.propagation?.methods).not.toHaveProperty('seed');
        expect(result.propagation?.methods).toHaveProperty('division');
      });

      it('should remove optional fields of a propagation method on null', () => {
        const knowledge = PlantKnowledgeBuilder.full();

        const result = knowledge
          .update({
            propagation: {
              methods: {
                seed: { seasons: null, bestPractices: null }
              }
            }
          })
          .toPrimitives();

        expect(result.propagation?.methods.seed).toBeDefined();
        expect(result.propagation?.methods.seed).not.toHaveProperty('seasons');
        expect(result.propagation?.methods.seed).not.toHaveProperty(
          'bestPractices'
        );
      });
    });
  });

  describe('wateringIntervalInDays', () => {
    it.each([
      ['daily', 1],
      ['weekly', 7],
      ['biweekly', 14],
      ['monthly', 30]
    ])('should be the days between two %s waterings', (frequency, days) => {
      expect(
        PlantKnowledgeBuilder.wateredAs(frequency).wateringIntervalInDays
      ).toBe(days);
    });

    it.each(['regular', 'none', 'Weekly', 'constructor'])(
      'should be absent for the text "%s"',
      (frequency) => {
        expect(
          PlantKnowledgeBuilder.wateredAs(frequency).wateringIntervalInDays
        ).toBeUndefined();
      }
    );

    it('should be absent without watering data', () => {
      expect(
        PlantKnowledgeBuilder.minimal().wateringIntervalInDays
      ).toBeUndefined();
    });
  });
});
