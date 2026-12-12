import type {
  PlantThermalMilestonePrimitives,
  PlantThermalPrimitives
} from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantThermalPrimitives.js';
import { ThermalMilestoneName } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/ThermalMilestoneName.js';
import { ThermalOriginEvent } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/ThermalOriginEvent.js';
import { PlantThermal } from '../../../../../../src/Contexts/Agro/Plants/domain/value-objects/PlantThermal.js';

export const ThermalMilestoneMother = {
  harvestFromTransplant(
    overrides: Partial<PlantThermalMilestonePrimitives> = {}
  ): PlantThermalMilestonePrimitives {
    return {
      milestone: ThermalMilestoneName.HARVEST,
      targetGdd: 1200,
      fromEvent: ThermalOriginEvent.TRANSPLANT,
      description: 'Standard mid-season cultivar',
      ...overrides
    };
  },

  floweringFromSowing(
    overrides: Partial<PlantThermalMilestonePrimitives> = {}
  ): PlantThermalMilestonePrimitives {
    return {
      milestone: ThermalMilestoneName.FLOWERING,
      targetGdd: 700,
      fromEvent: ThermalOriginEvent.SOWING,
      ...overrides
    };
  },

  maturityFromSowing(
    overrides: Partial<PlantThermalMilestonePrimitives> = {}
  ): PlantThermalMilestonePrimitives {
    return {
      milestone: ThermalMilestoneName.MATURITY,
      targetGdd: 1500,
      fromEvent: ThermalOriginEvent.SOWING,
      ...overrides
    };
  },

  approximate(
    milestone: PlantThermalMilestonePrimitives
  ): PlantThermalMilestonePrimitives {
    return { ...milestone, approximate: true };
  }
};

export class PlantThermalBuilder {
  private constructor(private readonly primitives: PlantThermalPrimitives) {}

  static tomato(): PlantThermalBuilder {
    return new PlantThermalBuilder({
      baseTemperature: 10,
      upperCutoff: 30,
      milestones: [ThermalMilestoneMother.harvestFromTransplant()],
      sources: ['UC Davis IPM, Tomato degree-day model']
    });
  }

  static minimal(): PlantThermalBuilder {
    return new PlantThermalBuilder({
      baseTemperature: 4.4,
      milestones: [ThermalMilestoneMother.floweringFromSowing()]
    });
  }

  withBaseTemperature(baseTemperature: number): PlantThermalBuilder {
    return this.with({ baseTemperature });
  }

  withUpperCutoff(upperCutoff: number): PlantThermalBuilder {
    return this.with({ upperCutoff });
  }

  withMilestones(
    milestones: PlantThermalMilestonePrimitives[]
  ): PlantThermalBuilder {
    return this.with({ milestones });
  }

  withApproximateHarvest(): PlantThermalBuilder {
    return this.withMilestones([
      ThermalMilestoneMother.approximate(
        ThermalMilestoneMother.harvestFromTransplant()
      ),
      ThermalMilestoneMother.floweringFromSowing({ approximate: false })
    ]);
  }

  withSources(sources: string[]): PlantThermalBuilder {
    return this.with({ sources });
  }

  withoutUpperCutoff(): PlantThermalBuilder {
    const { upperCutoff: _removed, ...rest } = this.primitives;
    return new PlantThermalBuilder(rest);
  }

  withoutSources(): PlantThermalBuilder {
    const { sources: _removed, ...rest } = this.primitives;
    return new PlantThermalBuilder(rest);
  }

  buildPrimitives(): PlantThermalPrimitives {
    return structuredClone(this.primitives);
  }

  build(): PlantThermal {
    return PlantThermal.fromPrimitives(this.buildPrimitives());
  }

  private with(
    overrides: Partial<PlantThermalPrimitives>
  ): PlantThermalBuilder {
    return new PlantThermalBuilder({ ...this.primitives, ...overrides });
  }
}
