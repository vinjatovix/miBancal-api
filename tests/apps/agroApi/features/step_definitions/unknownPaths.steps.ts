import { After, Given, When } from '@cucumber/cucumber';

import { buildRequest, prepareRequest, type AgroWorld } from './utils/index.js';

const LIMITED_ENVIRONMENT = 'development';
const ADDRESS_HEADER = 'X-Real-IP';

type Series = {
  address: string;
  count: number;
  routeOf: (sent: number) => string;
  status: number;
};

type LastRequest = { address: string; route: string; origin?: string };

const sendSeries = async ({
  address,
  count,
  routeOf,
  status
}: Series): Promise<void> => {
  for (let sent = 1; sent <= count; sent += 1) {
    await buildRequest({ method: 'get', route: routeOf(sent) })
      .set(ADDRESS_HEADER, address)
      .expect(status);
  }
};

const sweep = (address: string, count: number): Promise<void> =>
  sendSeries({
    address,
    count,
    routeOf: (sent) => `/no-such-path-${sent}`,
    status: 404
  });

const askLast = (
  world: AgroWorld,
  { address, route, origin }: LastRequest
): void => {
  prepareRequest(world, { method: 'GET', route }).set({
    [ADDRESS_HEADER]: address,
    ...(origin === undefined ? {} : { Origin: origin })
  });
};

Given('the request limits are on', function (this: AgroWorld) {
  const { NODE_ENV: previous } = process.env;
  this.restoreEnvironment = () => {
    process.env.NODE_ENV = previous;
  };
  process.env.NODE_ENV = LIMITED_ENVIRONMENT;
});

After(function (this: AgroWorld) {
  this.restoreEnvironment?.();
});

When(
  'the address {string} asks for {int} unknown paths and then for {string}',
  async function (
    this: AgroWorld,
    address: string,
    unknownPaths: number,
    route: string
  ) {
    await sweep(address, unknownPaths);
    askLast(this, { address, route });
  }
);

When(
  'the address {string} asks for {int} unknown paths and then for {string} from origin {string}',
  async function (
    this: AgroWorld,
    address: string,
    unknownPaths: number,
    route: string,
    origin: string
  ) {
    await sweep(address, unknownPaths);
    askLast(this, { address, route, origin });
  }
);

When(
  'the address {string} asks {int} times for {string} and then for {string}',
  async function (
    this: AgroWorld,
    address: string,
    count: number,
    servedRoute: string,
    route: string
  ) {
    await sendSeries({
      address,
      count,
      routeOf: () => servedRoute,
      status: 200
    });
    askLast(this, { address, route });
  }
);
