import type { PlantThermalChanges } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantPhenologyChanges.js';
import type {
  PlantThermalMilestonePrimitives,
  PlantThermalPrimitives
} from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantThermalPrimitives.js';
import { ThermalOriginEvent } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/ThermalOriginEvent.js';
import { PlantThermal } from '../../../../../../src/Contexts/Agro/Plants/domain/value-objects/PlantThermal.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  PlantThermalBuilder,
  ThermalMilestoneMother
} from '../mothers/PlantThermalBuilder.js';

const captureError = (run: () => unknown): unknown => {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
};

const expectRejectedAt = (run: () => unknown, path: string): void => {
  const error = captureError(run);
  expect(error).toBeInstanceOf(InvalidArgumentException);
  expect(Object.keys((error as InvalidArgumentException).errors ?? {})).toEqual(
    [path]
  );
};

const unknownValue = <T>(value: string): T => value as unknown as T;

describe('PlantThermal', () => {
  describe('primitives', () => {
    it('should round-trip a complete profile', () => {
      const primitives = PlantThermalBuilder.tomato().buildPrimitives();

      expect(PlantThermal.fromPrimitives(primitives).toPrimitives()).toEqual(
        primitives
      );
    });

    it('should emit profile and milestone keys in a fixed order', () => {
      const shuffled = {
        sources: ['FAO 56'],
        milestones: [
          {
            description: 'Reference cultivar',
            fromEvent: ThermalOriginEvent.SOWING,
            targetGdd: 900,
            milestone: ThermalMilestoneMother.floweringFromSowing().milestone
          }
        ],
        upperCutoff: 30,
        baseTemperature: 10
      } satisfies PlantThermalPrimitives;

      const primitives = PlantThermal.fromPrimitives(shuffled).toPrimitives();

      expect(Object.keys(primitives)).toEqual([
        'baseTemperature',
        'upperCutoff',
        'milestones',
        'sources'
      ]);
      expect(Object.keys(primitives.milestones[0] ?? {})).toEqual([
        'milestone',
        'targetGdd',
        'fromEvent',
        'description'
      ]);
    });

    it('should omit the cut-off, the sources and the description when absent', () => {
      const primitives = PlantThermalBuilder.minimal().build().toPrimitives();

      expect(primitives).not.toHaveProperty('upperCutoff');
      expect(primitives).not.toHaveProperty('sources');
      expect(primitives.milestones[0]).not.toHaveProperty('description');
    });

    it('should treat an empty sources list as no sources', () => {
      const primitives = PlantThermalBuilder.tomato()
        .withSources([])
        .build()
        .toPrimitives();

      expect(primitives).not.toHaveProperty('sources');
    });

    it('should store descriptions and citations trimmed', () => {
      const primitives = PlantThermalBuilder.tomato()
        .withMilestones([
          ThermalMilestoneMother.harvestFromTransplant({
            description: '  Mid-season cultivar  '
          })
        ])
        .withSources(['  FAO 56  '])
        .build()
        .toPrimitives();

      expect(primitives.milestones[0]?.description).toBe('Mid-season cultivar');
      expect(primitives.sources).toEqual(['FAO 56']);
    });

    it('should keep milestones and sources in the submitted order', () => {
      const milestones = [
        ThermalMilestoneMother.maturityFromSowing(),
        ThermalMilestoneMother.floweringFromSowing()
      ];
      const sources = ['Second study', 'First study'];

      const primitives = PlantThermalBuilder.tomato()
        .withMilestones(milestones)
        .withSources(sources)
        .build()
        .toPrimitives();

      expect(primitives.milestones).toEqual(milestones);
      expect(primitives.sources).toEqual(sources);
    });

    it('should keep decimal values unchanged', () => {
      const thermal = PlantThermalBuilder.tomato()
        .withBaseTemperature(4.4)
        .withMilestones([
          ThermalMilestoneMother.harvestFromTransplant({ targetGdd: 1234.5 })
        ])
        .build();

      expect(thermal.baseTemperature).toBe(4.4);
      expect(thermal.toPrimitives().milestones[0]?.targetGdd).toBe(1234.5);
    });

    it('should build from a complete change set the same profile', () => {
      const primitives = PlantThermalBuilder.tomato().buildPrimitives();

      expect(PlantThermal.fromChanges(primitives).toPrimitives()).toEqual(
        primitives
      );
    });

    it('should accept a flowering target above the harvest target', () => {
      const milestones = [
        ThermalMilestoneMother.floweringFromSowing({ targetGdd: 900 }),
        ThermalMilestoneMother.harvestFromTransplant({ targetGdd: 500 })
      ];

      const thermal = PlantThermalBuilder.tomato()
        .withMilestones(milestones)
        .build();

      expect(thermal.toPrimitives().milestones).toEqual(milestones);
    });

    it.each([-5, 35])('should accept a base temperature of %p', (base) => {
      const thermal = PlantThermalBuilder.minimal()
        .withBaseTemperature(base)
        .build();

      expect(thermal.baseTemperature).toBe(base);
    });

    it('should accept a cut-off slightly above the base', () => {
      const thermal = PlantThermalBuilder.tomato()
        .withBaseTemperature(10)
        .withUpperCutoff(10.1)
        .build();

      expect(thermal.upperCutoff).toBe(10.1);
    });
  });

  describe('approximate milestones', () => {
    it('should keep a milestone marked approximate', () => {
      const thermal = PlantThermalBuilder.tomato()
        .withMilestones([
          ThermalMilestoneMother.approximate(
            ThermalMilestoneMother.harvestFromTransplant()
          )
        ])
        .build();

      expect(thermal.milestones[0]?.approximate).toBe(true);
      expect(thermal.toPrimitives().milestones[0]?.approximate).toBe(true);
    });

    it.each([
      ['without the flag', ThermalMilestoneMother.harvestFromTransplant()],
      [
        'with the flag set to false',
        ThermalMilestoneMother.harvestFromTransplant({ approximate: false })
      ]
    ])('should treat a milestone %s as precise', (_case, milestone) => {
      const thermal = PlantThermalBuilder.tomato()
        .withMilestones([milestone])
        .build();

      expect(thermal.milestones[0]?.approximate).toBe(false);
      expect(thermal.toPrimitives().milestones[0]).not.toHaveProperty(
        'approximate'
      );
    });

    it('should keep the flag when the milestones are replaced', () => {
      const milestones = [
        ThermalMilestoneMother.approximate(
          ThermalMilestoneMother.floweringFromSowing()
        ),
        ThermalMilestoneMother.harvestFromTransplant()
      ];

      const after = PlantThermalBuilder.tomato()
        .build()
        .update({ milestones })
        .toPrimitives();

      expect(after.milestones.map((m) => m.approximate)).toEqual([
        true,
        undefined
      ]);
    });
  });

  describe('milestone rejections', () => {
    it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
      'should reject a target of %p at the offending milestone',
      (targetGdd) => {
        const builder = PlantThermalBuilder.tomato().withMilestones([
          ThermalMilestoneMother.floweringFromSowing(),
          ThermalMilestoneMother.harvestFromTransplant({ targetGdd })
        ]);

        expectRejectedAt(
          () => builder.build(),
          'phenology.thermal.milestones.1.targetGdd'
        );
      }
    );

    it.each([
      ['blank', '   '],
      ['too long', 'x'.repeat(2001)]
    ])('should reject a %s description', (_case, description) => {
      const builder = PlantThermalBuilder.tomato().withMilestones([
        ThermalMilestoneMother.harvestFromTransplant({ description })
      ]);

      expectRejectedAt(
        () => builder.build(),
        'phenology.thermal.milestones.0.description'
      );
    });

    it.each<[keyof PlantThermalMilestonePrimitives, string]>([
      ['milestone', 'phenology.thermal.milestones.0.milestone'],
      ['fromEvent', 'phenology.thermal.milestones.0.fromEvent']
    ])('should reject an unknown %s value', (field, path) => {
      const builder = PlantThermalBuilder.tomato().withMilestones([
        ThermalMilestoneMother.harvestFromTransplant({
          [field]: unknownValue('germination')
        })
      ]);

      expectRejectedAt(() => builder.build(), path);
    });
  });

  describe('profile rejections', () => {
    it.each([-5.01, 35.01, Number.NaN])(
      'should reject a base temperature of %p',
      (base) => {
        const builder = PlantThermalBuilder.minimal().withBaseTemperature(base);

        expectRejectedAt(
          () => builder.build(),
          'phenology.thermal.baseTemperature'
        );
      }
    );

    it.each([
      ['equal to the base', 10],
      ['below the base', 9],
      ['above 50 °C', 50.01]
    ])('should reject a cut-off %s', (_case, upperCutoff) => {
      const builder = PlantThermalBuilder.tomato()
        .withBaseTemperature(10)
        .withUpperCutoff(upperCutoff);

      expectRejectedAt(() => builder.build(), 'phenology.thermal.upperCutoff');
    });

    it.each<[string, PlantThermalMilestonePrimitives[]]>([
      ['no milestones', []],
      [
        'more than three milestones',
        [
          ThermalMilestoneMother.floweringFromSowing(),
          ThermalMilestoneMother.harvestFromTransplant(),
          ThermalMilestoneMother.maturityFromSowing(),
          ThermalMilestoneMother.maturityFromSowing({ targetGdd: 1600 })
        ]
      ],
      [
        'a repeated milestone name',
        [
          ThermalMilestoneMother.harvestFromTransplant(),
          ThermalMilestoneMother.harvestFromTransplant({
            fromEvent: ThermalOriginEvent.SOWING
          })
        ]
      ]
    ])('should reject %s', (_case, milestones) => {
      const builder = PlantThermalBuilder.tomato().withMilestones(milestones);

      expectRejectedAt(() => builder.build(), 'phenology.thermal.milestones');
    });

    it('should reject a blank citation at its position', () => {
      const builder = PlantThermalBuilder.tomato().withSources(['FAO 56', ' ']);

      expectRejectedAt(() => builder.build(), 'phenology.thermal.sources.1');
    });

    it('should reject citations that repeat after trimming, ignoring case', () => {
      const builder = PlantThermalBuilder.tomato().withSources([
        'FAO 56',
        ' fao 56 '
      ]);

      expectRejectedAt(() => builder.build(), 'phenology.thermal.sources');
    });

    it('should reject more than 200 citations', () => {
      const sources = Array.from({ length: 201 }, (_v, i) => `Study ${i}`);
      const builder = PlantThermalBuilder.tomato().withSources(sources);

      expectRejectedAt(() => builder.build(), 'phenology.thermal.sources');
    });

    it.each<[string, PlantThermalChanges, string]>([
      [
        'without a base temperature',
        { milestones: [ThermalMilestoneMother.harvestFromTransplant()] },
        'phenology.thermal.baseTemperature'
      ],
      [
        'without milestones',
        { baseTemperature: 10 },
        'phenology.thermal.milestones'
      ]
    ])('should reject a new profile %s', (_case, changes, path) => {
      expectRejectedAt(() => PlantThermal.fromChanges(changes), path);
    });
  });

  describe('update', () => {
    const stored = (): PlantThermal => PlantThermalBuilder.tomato().build();

    it('should change only the cut-off when only the cut-off is sent', () => {
      const before = stored().toPrimitives();

      const after = stored().update({ upperCutoff: 32 }).toPrimitives();

      expect(after).toEqual({ ...before, upperCutoff: 32 });
    });

    it('should replace the milestone list as a whole', () => {
      const thermal = PlantThermalBuilder.tomato()
        .withMilestones([
          ThermalMilestoneMother.floweringFromSowing(),
          ThermalMilestoneMother.harvestFromTransplant()
        ])
        .build();
      const milestones = [ThermalMilestoneMother.maturityFromSowing()];

      const after = thermal.update({ milestones }).toPrimitives();

      expect(after.milestones).toEqual(milestones);
    });

    it('should remove the cut-off and the sources sent as null', () => {
      const after = stored()
        .update({ upperCutoff: null, sources: null })
        .toPrimitives();

      expect(after).not.toHaveProperty('upperCutoff');
      expect(after).not.toHaveProperty('sources');
      expect(after.baseTemperature).toBe(10);
    });

    it('should remove the stored sources when an empty list is sent', () => {
      const after = stored().update({ sources: [] }).toPrimitives();

      expect(after).not.toHaveProperty('sources');
    });

    it('should keep a reordered list in its new order', () => {
      const thermal = PlantThermalBuilder.tomato()
        .withSources(['First study', 'Second study'])
        .build();

      const after = thermal
        .update({ sources: ['Second study', 'First study'] })
        .toPrimitives();

      expect(after.sources).toEqual(['Second study', 'First study']);
    });

    it('should produce the same primitives when the values are resent', () => {
      const primitives = stored().toPrimitives();

      expect(stored().update(primitives).toPrimitives()).toEqual(primitives);
    });

    it('should reject a base that leaves the stored cut-off not above it', () => {
      expectRejectedAt(
        () => stored().update({ baseTemperature: 32 }),
        'phenology.thermal.upperCutoff'
      );
    });

    it('should reject a cut-off not above the stored base', () => {
      expectRejectedAt(
        () => stored().update({ upperCutoff: 9 }),
        'phenology.thermal.upperCutoff'
      );
    });
  });
});
