import type { Server } from 'node:http';
import request from 'supertest';
import type { CreateAnomalyDto } from '../../../../../../src/Contexts/Agro/Anomalies/application/useCases/interfaces/CreateAnomalyDto.js';
import type { PestEmergencePrimitives } from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import type { AnomalyCategory } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyCategory.js';
import type { AnomalyPrimitives } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyPrimitives.js';
import type {
  InfectionCriteriaPrimitives,
  RiskSeasonPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import { PestEmergenceMother } from '../../../../../Contexts/Agro/Anomalies/domain/emergence/PestEmergenceMother.js';
import { InfectionCriteriaMother } from '../../../../../Contexts/Agro/Anomalies/domain/weatherRisk/InfectionCriteriaMother.js';
import { RiskSeasonMother } from '../../../../../Contexts/Agro/Anomalies/domain/weatherRisk/RiskSeasonMother.js';
import { random } from '../../../../../Contexts/shared/fixtures/random.js';

export type WeatherRiskBlocks = {
  riskSeason: RiskSeasonPrimitives;
  infectionCriteria?: InfectionCriteriaPrimitives;
};

const DEFAULT_PEST_RISK: WeatherRiskBlocks = {
  riskSeason: RiskSeasonMother.summer()
};

const DEFAULT_DISEASE_RISK: WeatherRiskBlocks = {
  riskSeason: RiskSeasonMother.summer(),
  infectionCriteria: InfectionCriteriaMother.hutton()
};

export const AnomalySeeder = (httpServer: Server, token: string) => {
  return {
    async withEmergence(
      slug: string,
      emergence: PestEmergencePrimitives = PestEmergenceMother.complete()
    ): Promise<AnomalyPrimitives> {
      return this.create({ slug, category: 'pest', emergence });
    },
    async withRiskSeason(
      slug: string,
      riskSeason: RiskSeasonPrimitives = RiskSeasonMother.summer(),
      overrides: Partial<CreateAnomalyDto> = {}
    ): Promise<AnomalyPrimitives> {
      return this.create({
        category: 'pest',
        ...overrides,
        slug,
        riskSeason
      });
    },
    async withInfectionCriteria(
      slug: string,
      infectionCriteria: InfectionCriteriaPrimitives = InfectionCriteriaMother.hutton(),
      riskSeason: RiskSeasonPrimitives = RiskSeasonMother.summer()
    ): Promise<AnomalyPrimitives> {
      return this.create({
        slug,
        category: 'disease',
        riskSeason,
        infectionCriteria
      });
    },
    async withWeatherRisk(
      slug: string,
      category: Exclude<AnomalyCategory, 'disorder'>,
      blocks: WeatherRiskBlocks = category === 'pest'
        ? DEFAULT_PEST_RISK
        : DEFAULT_DISEASE_RISK,
      overrides: Partial<CreateAnomalyDto> = {}
    ): Promise<AnomalyPrimitives> {
      return this.create({ ...overrides, slug, category, ...blocks });
    },
    async create(
      overrides: Partial<CreateAnomalyDto> = {}
    ): Promise<AnomalyPrimitives> {
      // Long enough to keep slugs unique, short enough for the length limit.
      const slug = overrides.slug || random.word({ min: 8, max: 30 });
      const body: CreateAnomalyDto = {
        id: random.uuid(),
        slug,
        name: `${slug} anomaly`,
        category: 'pest',
        ...overrides
      };

      const response = await request(httpServer)
        .post('/api/v1/anomalies')
        .set('Authorization', `Bearer ${token}`)
        .send(body);

      if (response.status !== 201) {
        throw new Error(`AnomalySeeder failed: ${response.text}`);
      }

      return response.body as AnomalyPrimitives;
    },
    async createMany(
      count: number,
      overrides: Partial<CreateAnomalyDto> = {}
    ): Promise<AnomalyPrimitives[]> {
      const anomalies: AnomalyPrimitives[] = [];

      for (let i = 0; i < count; i++) {
        const anomaly = await this.create(overrides); // NOSONAR: inserted one by one; unsorted listings return insertion order, which scenarios assert
        anomalies.push(anomaly);
      }

      return anomalies;
    }
  };
};
