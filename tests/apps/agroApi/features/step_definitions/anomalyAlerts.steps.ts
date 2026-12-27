import { Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';
import request from 'supertest';

import type { RiskSeasonPrimitives } from '../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import { PestEmergenceMother } from '../../../../Contexts/Agro/Anomalies/domain/emergence/PestEmergenceMother.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  currentResponse,
  suite,
  tokenFor,
  type AgroWorld
} from './utils/index.js';

type AlertLocationBody = {
  locationId: string;
  permission: string;
  status: string;
  now?: number;
  soon?: number;
  reason?: string;
};

type AlertSummaryBody = {
  totals: { now: number; soon: number };
  locations: AlertLocationBody[];
};

const siteIdOf = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  assert.exists(id, `No site named ${name} was seeded`);

  return id;
};

const responseSummary = async (world: AgroWorld): Promise<AlertSummaryBody> =>
  (await currentResponse(world)).body as AlertSummaryBody;

const alertsOfSite = async (
  world: AgroWorld,
  name: string
): Promise<AlertLocationBody> => {
  const locationId = siteIdOf(world, name);
  const item = (await responseSummary(world)).locations.find(
    (location) => location.locationId === locationId
  );
  assert.exists(item, `Site ${name} is not in the anomaly alerts`);

  return item;
};

const namesOf = (list: string): string[] =>
  list
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name.length > 0);

Given(
  'a site {string} of another user at {float}, {float}',
  async function (
    this: AgroWorld,
    name: string,
    latitude: number,
    longitude: number
  ) {
    const id = random.uuid();
    await request(suite().httpServer)
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${tokenFor(this, 'anotherUser')}`)
      .send({ id, name, latitude, longitude })
      .expect(201);

    this.namedIds.set(name, id);
  }
);

Given(
  'a seeded pest {string} due soon with the risk season',
  async function (this: AgroWorld, slug: string, docString: string) {
    const anomaly = await suite().seeders.anomaly.withRiskSeason(
      slug,
      JSON.parse(docString) as RiskSeasonPrimitives,
      { emergence: PestEmergenceMother.complete() }
    );
    this.namedIds.set(slug, anomaly.id);
  }
);

Then(
  'the anomaly alert totals should be {int} now and {int} soon',
  async function (this: AgroWorld, now: number, soon: number) {
    assert.deepEqual((await responseSummary(this)).totals, { now, soon });
  }
);

Then(
  'the anomaly alerts of site {string} should be {int} now and {int} soon',
  async function (this: AgroWorld, name: string, now: number, soon: number) {
    const { permission: _permission, ...alerts } = await alertsOfSite(
      this,
      name
    );
    assert.deepEqual(alerts, {
      locationId: siteIdOf(this, name),
      status: 'available',
      now,
      soon
    });
  }
);

Then(
  'the anomaly alerts of site {string} should be unavailable because {string}',
  async function (this: AgroWorld, name: string, reason: string) {
    const { permission: _permission, ...alerts } = await alertsOfSite(
      this,
      name
    );
    assert.deepEqual(alerts, {
      locationId: siteIdOf(this, name),
      status: 'unavailable',
      reason
    });
  }
);

Then(
  'the anomaly alerts should list exactly the sites {string} in order',
  async function (this: AgroWorld, names: string) {
    assert.deepEqual(
      (await responseSummary(this)).locations.map(
        ({ locationId }) => locationId
      ),
      namesOf(names).map((name) => siteIdOf(this, name))
    );
  }
);

Then(
  'the anomaly alerts of site {string} should have the permission {string}',
  async function (this: AgroWorld, name: string, permission: string) {
    assert.equal((await alertsOfSite(this, name)).permission, permission);
  }
);

Then(
  'the anomaly alerts should list no site',
  async function (this: AgroWorld) {
    assert.deepEqual((await responseSummary(this)).locations, []);
  }
);
