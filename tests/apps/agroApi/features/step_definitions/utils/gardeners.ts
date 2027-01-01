import { assert } from 'chai';

import type { SeededUser } from '../../shared/seeders/index.js';
import type { AgroWorld } from './world.js';

export const emailOf = (name: string): string => `${name}@seeded.com`;

export const gardenerNamed = (world: AgroWorld, name: string): SeededUser => {
  const gardener = world.seededUsers.get(emailOf(name));
  assert.exists(gardener, `No gardener ${name} was seeded`);

  return gardener;
};

/** The id behind a name of the scenario, or the id itself. */
export const idBehind = (world: AgroWorld, nameOrId: string): string =>
  world.namedIds.get(nameOrId) ?? nameOrId;

export const idOf = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  assert.exists(id, `Nothing named ${name} was seeded`);

  return id;
};
