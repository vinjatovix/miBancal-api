import type { PlantProps } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantProps.js';
import { PollinationType } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PollinationType.js';
import {
  PlantFlowering,
  PlantHarvest,
  PlantPhenology,
  PlantSowing,
  type PlantThermal,
  Pollination
} from '../../../../../../src/Contexts/Agro/Plants/domain/value-objects/index.js';
import { MonthSet } from '../../../../../../src/shared/domain/value-objects/MonthSet.js';
import { Range } from '../../../../../../src/shared/domain/value-objects/Range.js';
import { random } from '../../../../shared/fixtures/random.js';

const month = () => random.integer({ min: 1, max: 12 });

export const PlantPhenologyBuilder = {
  withThermal(
    thermal: PlantThermal,
    base: PlantProps['phenology'] = PlantPhenologyBuilder.tomato()
  ): PlantProps['phenology'] {
    return new PlantPhenology({
      ...(base.sowing !== undefined && { sowing: base.sowing }),
      flowering: base.flowering,
      harvest: base.harvest,
      thermal
    });
  },

  generic(): PlantProps['phenology'] {
    return new PlantPhenology({
      sowing: new PlantSowing({
        seedsPerHole: new Range(1, 3),
        germinationDays: new Range(7, 14),
        months: new MonthSet([3]),
        methods: {
          direct: { depthCm: new Range(1, 2) }
        }
      }),
      flowering: new PlantFlowering({
        months: new MonthSet([6])
      }),
      harvest: new PlantHarvest({
        months: new MonthSet([9])
      })
    });
  },

  random(): PlantProps['phenology'] {
    return new PlantPhenology({
      sowing: new PlantSowing({
        seedsPerHole: new Range(1, random.integer({ min: 2, max: 5 })),
        germinationDays: new Range(3, random.integer({ min: 10, max: 30 })),
        months: new MonthSet([month()]),
        methods: {
          direct: { depthCm: new Range(1, random.integer({ min: 5, max: 10 })) }
        }
      }),
      flowering: new PlantFlowering({
        months: new MonthSet([month(), month()])
      }),
      harvest: new PlantHarvest({
        months: new MonthSet([month(), month()])
      })
    });
  },

  full(): PlantProps['phenology'] {
    return new PlantPhenology({
      sowing: new PlantSowing({
        seedsPerHole: new Range(1, random.integer({ min: 2, max: 5 })),
        germinationDays: new Range(3, random.integer({ min: 10, max: 30 })),
        months: new MonthSet([month(), month()]),
        methods: {
          direct: { depthCm: new Range(1, random.integer({ min: 2, max: 5 })) },
          starter: {
            depthCm: new Range(0, random.integer({ min: 1, max: 2 }))
          }
        }
      }),
      flowering: new PlantFlowering({
        months: new MonthSet([month(), month()]),
        pollination: new Pollination({
          types: [PollinationType.INSECT],
          agents: ['bees', 'butterflies']
        })
      }),
      harvest: new PlantHarvest({
        months: new MonthSet([month(), month()]),
        description: 'Harvest when fruits are fully ripe.'
      })
    });
  },

  tomato(): PlantProps['phenology'] {
    return new PlantPhenology({
      sowing: new PlantSowing({
        seedsPerHole: new Range(1, 2),
        germinationDays: new Range(5, 10),
        months: new MonthSet([3, 4]),
        methods: {
          direct: { depthCm: new Range(1, 2) },
          starter: { depthCm: new Range(0, 1) }
        }
      }),
      flowering: new PlantFlowering({
        months: new MonthSet([6, 7]),
        // Self-pollinated, helped by the bees shaking its flowers.
        pollination: new Pollination({
          types: [PollinationType.SELF, PollinationType.INSECT],
          agents: ['bees']
        })
      }),
      harvest: new PlantHarvest({
        months: new MonthSet([8, 9]),
        description: 'Harvest when fruits are fully red.'
      })
    });
  },

  // A vegetatively propagated / sterile crop: no seed cycle at all.
  seedless(): PlantProps['phenology'] {
    return new PlantPhenology({
      flowering: new PlantFlowering({
        months: new MonthSet([5])
      }),
      harvest: new PlantHarvest({
        months: new MonthSet([8])
      })
    });
  },

  lettuce(): PlantProps['phenology'] {
    return new PlantPhenology({
      sowing: new PlantSowing({
        seedsPerHole: new Range(1, 3),
        germinationDays: new Range(7, 14),
        months: new MonthSet([2, 3]),
        methods: {
          direct: { depthCm: new Range(0.5, 1) }
        }
      }),
      flowering: new PlantFlowering({
        months: new MonthSet([5, 6])
      }),
      harvest: new PlantHarvest({
        months: new MonthSet([4, 5]),
        description: 'Harvest when leaves are tender and before flowering.'
      })
    });
  }
};
