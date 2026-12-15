import { assert } from 'chai';

import type { AgroWorld } from './world.js';

const groups = new WeakMap<AgroWorld, Map<string, string[]>>();

export const registerCropGroup = (
  world: AgroWorld,
  group: string,
  names: string[]
): void => {
  const known = groups.get(world) ?? new Map<string, string[]>();
  known.set(group, names);
  groups.set(world, known);
};

const namesOf = (world: AgroWorld, token: string): string[] =>
  groups.get(world)?.get(token) ?? [token];

/**
 * Crop ids for a comma-separated list of crop names, in order. A token that
 * names a group of crops stands for every crop of the group.
 */
export const cropIdsOf = (world: AgroWorld, list: string): string[] =>
  list
    .split(',')
    .map((token) => token.trim())
    .flatMap((token) => namesOf(world, token))
    .map((name) => {
      const id = world.namedIds.get(name);
      assert.exists(id, `No crop named ${name} was seeded`);

      return id;
    });
