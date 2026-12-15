import { random } from '../../../../../Contexts/shared/fixtures/random.js';

type Body = Record<string, unknown>;

export const buildCreateBedBody = (overrides: Body = {}): Body => ({
  id: random.uuid(),
  locationId: random.uuid(),
  name: 'Raised bed',
  width: 120,
  height: 240,
  depth: 30.5,
  ...overrides
});

export const buildUpdateBedBody = (overrides: Body = {}): Body => ({
  name: 'Renamed bed',
  width: 150,
  height: 250,
  depth: 40,
  ...overrides
});

export const buildClassifiedCreateBedBody = (overrides: Body = {}): Body =>
  buildCreateBedBody({
    environment: 'greenhouse',
    bedType: 'container',
    ...overrides
  });

export const INVALID_CLASSIFICATION_VALUES: ReadonlyArray<
  [string, 'environment' | 'bedType', unknown]
> = [
  ['an unknown environment', 'environment', 'polytunnel'],
  ['a mis-cased environment', 'environment', 'Greenhouse'],
  ['a padded environment', 'environment', ' outdoor'],
  ['an empty environment', 'environment', ''],
  ['a numeric environment', 'environment', 42],
  ['a list environment', 'environment', ['outdoor']],
  ['an object environment', 'environment', { value: 'outdoor' }],
  ['a mis-cased type', 'bedType', 'Raised_Bed'],
  ['a hyphenated type', 'bedType', 'raised-bed'],
  ['an empty type', 'bedType', ''],
  ['a numeric type', 'bedType', 42],
  ['a list type', 'bedType', ['container']],
  ['an object type', 'bedType', { value: 'container' }]
];
