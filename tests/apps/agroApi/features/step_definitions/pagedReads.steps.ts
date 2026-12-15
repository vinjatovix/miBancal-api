import { Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import {
  buildRequest,
  interpolateRoute,
  valueAtPath,
  type AgroWorld
} from './utils/index.js';

type Listed = { id: string } & Record<string, unknown>;

const byName = new Intl.Collator('es', { sensitivity: 'accent' });

const pagedItems = (world: AgroWorld): Listed[] => {
  assert.exists(world.responses, 'No pages were requested in this scenario');

  return (world.responses ?? []).flatMap((response) => {
    const { data } = response.body as { data?: Listed[] };
    assert.isArray(data, 'A page has no list of items');

    return data ?? [];
  });
};

const namedIds = (world: AgroWorld, csv: string): string[] =>
  csv.split(',').map((raw) => {
    const name = raw.trim();
    const id = world.namedIds.get(name);
    assert.exists(id, `Nothing named "${name}" was seeded`);

    return id;
  });

const assertOrdered = (
  items: readonly Listed[],
  compare: (left: Listed, right: Listed) => number
): void => {
  items.slice(1).forEach((item, index) => {
    const previous = items[index] as Listed;
    assert.isAtMost(
      compare(previous, item),
      0,
      `"${previous.id}" is listed before "${item.id}" out of order`
    );
  });
};

When(
  'I request pages 1 to {int} of {string} together',
  async function (this: AgroWorld, lastPage: number, route: string) {
    const path = interpolateRoute(route, this.placeholders());
    const separator = path.includes('?') ? '&' : '?';

    this.responses = await Promise.all(
      Array.from({ length: lastPage }, (_, index) =>
        buildRequest({
          method: 'get',
          route: `${path}${separator}pagination[page]=${index + 1}`
        })
      )
    );
  }
);

Then(
  'the pages together should list each of {string} exactly once',
  function (this: AgroWorld, names: string) {
    const ids = pagedItems(this).map((item) => item.id);

    assert.lengthOf(new Set(ids), ids.length, 'An item is listed twice');
    assert.sameMembers(ids, namedIds(this, names));
  }
);

Then('the pages together should be ordered by id', function (this: AgroWorld) {
  assertOrdered(pagedItems(this), (left, right) =>
    left.id.localeCompare(right.id)
  );
});

Then(
  'the pages together should be ordered by {string} and then by id',
  function (this: AgroWorld, field: string) {
    assertOrdered(
      pagedItems(this),
      (left, right) =>
        byName.compare(
          String(valueAtPath(left, field)),
          String(valueAtPath(right, field))
        ) || left.id.localeCompare(right.id)
    );
  }
);
