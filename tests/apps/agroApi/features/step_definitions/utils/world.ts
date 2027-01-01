import { World } from '@cucumber/cucumber';
import type request from 'supertest';

import type { Nullable } from '../../../../../../src/shared/domain/types/Nullable.js';
import type { SeededUser } from '../../shared/seeders/index.js';

export type HttpMethod =
  'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS';

export type PlaceholderKey =
  | 'bedId'
  | 'locationId'
  | 'plantId'
  | 'familyId'
  | 'familySlug'
  | 'familyName'
  | 'otherFamilyId'
  | 'cropId'
  | 'userId'
  | 'targetEmail'
  | 'targetUsername'
  | 'anomalyId'
  | 'anomalySlug'
  | 'otherAnomalyId'
  | 'otherAnomalySlug'
  | 'gardenInputId'
  | 'gardenInputSlug'
  | 'plantRelationId'
  | 'sourcePlantId'
  | 'targetPlantId';

const PLACEHOLDER_KEYS: readonly PlaceholderKey[] = [
  'bedId',
  'locationId',
  'plantId',
  'familyId',
  'familySlug',
  'familyName',
  'otherFamilyId',
  'cropId',
  'userId',
  'targetEmail',
  'targetUsername',
  'anomalyId',
  'anomalySlug',
  'otherAnomalyId',
  'otherAnomalySlug',
  'gardenInputId',
  'gardenInputSlug',
  'plantRelationId',
  'sourcePlantId',
  'targetPlantId'
];

export type OperationAnswer = {
  operation: string;
  method: string;
  route: string;
  response: request.Response;
};

/** Scenario context: built fresh by Cucumber for every scenario. */
export class AgroWorld extends World {
  bedId?: string;
  locationId?: string;
  plantId?: string;
  familyId?: string;
  familySlug?: string;
  familyName?: string;
  otherFamilyId?: string;
  cropId?: string;
  userId?: string;
  targetEmail?: string;
  targetUsername?: string;
  anomalyId?: string;
  anomalySlug?: string;
  otherAnomalyId?: string;
  otherAnomalySlug?: string;
  gardenInputId?: string;
  gardenInputSlug?: string;
  plantRelationId?: string;
  sourcePlantId?: string;
  targetPlantId?: string;

  loggedInToken?: string;
  loggedInEmail?: string;

  /** Plain activation token of the scenario (seeded or read from an email). */
  activationToken?: string;
  /** Accounts the scenario seeded, by email. */
  readonly seededUsers = new Map<string, SeededUser>();
  /** Ids of the resources a scenario names (plants, locations, beds), by name. */
  readonly namedIds = new Map<string, string>();

  route?: string;
  method?: HttpMethod;
  ifMatch?: string;
  ifNoneMatch?: string;
  /** Layout `ETag` read before the scenario changed anything. */
  heldLayoutTag?: string;
  request?: request.Test;

  responses?: request.Response[];
  operationAnswers?: OperationAnswer[];
  /** Puts back what the scenario changed in the process environment. */
  restoreEnvironment?: () => void;
  storedDocument?: Nullable<Record<string, unknown>>;

  /**
   * Values that `<key>` placeholders in routes and bodies can read: the
   * scenario ids, then the resources it named.
   */
  placeholders(): Readonly<Partial<Record<string, string>>> {
    const values: Partial<Record<string, string>> = Object.fromEntries(
      this.namedIds
    );

    for (const key of PLACEHOLDER_KEYS) {
      const value = this[key];
      if (value !== undefined) {
        values[key] = value;
      }
    }

    return values;
  }
}
