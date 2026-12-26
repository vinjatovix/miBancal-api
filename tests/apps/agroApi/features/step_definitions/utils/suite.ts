import type { Server } from 'node:http';
import { asValue, type NameAndRegistrationPair } from 'awilix';
import type { Binary, Db, MongoClient } from 'mongodb';

import { AgroBackApp } from '../../../../../../src/apps/agroApi/AgroBackApp.js';
import {
  createAppContainer,
  type AppContainer,
  type ContainerCradle
} from '../../../../../../src/apps/agroApi/container.js';
import type { UserSession } from '../../../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import type { AuthRepository } from '../../../../../../src/Contexts/Auth/domain/repositories/interfaces/AuthRepository.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import type {
  EncrypterTool,
  OneTimeTokenTool
} from '../../../../../../src/Contexts/shared/plugins/index.js';
import type { EnvironmentArranger } from '../../../../../../src/shared/infrastructure/arranger/EnvironmentArranger.js';
import {
  DBClientFactory,
  DBConfigFactory
} from '../../../../../../src/shared/infrastructure/persistence/index.js';
import { random } from '../../../../../Contexts/shared/fixtures/random.js';
import { SOURCE_ROOT } from '../../../../../shared/sourceRoot.js';
import { FakeGithubIdentityProvider } from '../../shared/fakes/FakeGithubIdentityProvider.js';
import { FakeGoogleIdTokenVerifier } from '../../shared/fakes/FakeGoogleIdTokenVerifier.js';
import {
  AnomalySeeder,
  FamilySeeder,
  GardenInputSeeder,
  PlantSeeder,
  UserSeeder
} from '../../shared/seeders/index.js';
import { recordRequestLog, type RequestLogRecorder } from './requestLog.js';
import { signSession, storeSession, type SignedSession } from './sessions.js';
import { SuiteClock } from './suiteClock.js';

export type SuiteRole = 'admin' | 'user' | 'anotherUser' | 'collaborator';

export interface SuiteResources {
  readonly app: AgroBackApp;
  readonly httpServer: Server;
  readonly client: MongoClient;
  readonly container: AppContainer;
  readonly appContainer: AppContainer;
  readonly environmentArranger: EnvironmentArranger;
  readonly clock: SuiteClock;
  readonly requestLog: RequestLogRecorder;
  readonly tokens: Readonly<Record<SuiteRole, string>>;
  /** The sessions that the start-up tokens name, stored before each scenario. */
  readonly sessions: Readonly<Record<SuiteRole, UserSession>>;
  readonly ids: Readonly<Record<SuiteRole, string>>;
  readonly usernames: Readonly<Record<SuiteRole, string>>;
  readonly fakes: Readonly<{
    google: FakeGoogleIdTokenVerifier;
    github: FakeGithubIdentityProvider;
  }>;
  readonly seeders: Readonly<{
    plant: ReturnType<typeof PlantSeeder>;
    family: ReturnType<typeof FamilySeeder>;
    anomaly: ReturnType<typeof AnomalySeeder>;
    gardenInput: ReturnType<typeof GardenInputSeeder>;
    user: ReturnType<typeof UserSeeder>;
  }>;
}

const SUITE_USERS: Readonly<
  Record<SuiteRole, { email: string; roles: string[] }>
> = {
  admin: { email: 'admin@tsapi.com', roles: ['admin'] },
  user: { email: 'user@tsapi.com', roles: ['user'] },
  anotherUser: { email: 'anotheruser@tsapi.com', roles: ['user'] },
  collaborator: { email: 'collaborator@tsapi.com', roles: ['collaborator'] }
};

const SUITE_ROLES: readonly SuiteRole[] = [
  'admin',
  'user',
  'anotherUser',
  'collaborator'
];

const signSuiteSessions = async (
  container: AppContainer,
  ids: Readonly<Record<SuiteRole, string>>,
  usernames: Readonly<Record<SuiteRole, string>>
): Promise<Record<SuiteRole, SignedSession>> => {
  const sessionFor = (role: SuiteRole): Promise<SignedSession> =>
    signSession(container, {
      id: ids[role],
      username: usernames[role],
      ...SUITE_USERS[role]
    });

  return {
    admin: await sessionFor('admin'),
    user: await sessionFor('user'),
    anotherUser: await sessionFor('anotherUser'),
    collaborator: await sessionFor('collaborator')
  };
};

const buildSuite = async (): Promise<SuiteResources> => {
  const client = await DBClientFactory.createClient(
    'agroApi',
    DBConfigFactory.createConfig()
  );

  const clock = new SuiteClock();
  const fakes = {
    google: new FakeGoogleIdTokenVerifier(),
    github: new FakeGithubIdentityProvider()
  };
  const overrides: NameAndRegistrationPair<ContainerCradle> = {
    clock: asValue(clock.now),
    googleIdTokenVerifier: asValue(fakes.google),
    githubIdentityProvider: asValue(fakes.github)
  };

  const container = await createAppContainer({
    db: client.db(),
    client,
    sourceRoot: SOURCE_ROOT,
    overrides
  });

  const environmentArranger = container.resolve<EnvironmentArranger>(
    'environmentArranger'
  );
  // Starting the app replays every migration (cleaning also empties the
  // changelog), and they fail on whatever the previous run left behind.
  await environmentArranger.arrange();

  const app = new AgroBackApp({
    host: process.env.HOST || 'http://localhost',
    port: process.env.PORT || '0',
    sourceRoot: SOURCE_ROOT,
    overrides
  });

  const requestLog = recordRequestLog(container.resolve('logger'));
  await app.start(requestLog.logger);

  if (!app.httpServer) {
    throw new TypeError('HTTP server is not available');
  }

  const httpServer = app.httpServer;

  if (!app.container) {
    throw new TypeError('Application container is not available');
  }

  const appContainer = app.container;
  const encrypter = container.resolve<EncrypterTool>('encrypter');

  const ids: Record<SuiteRole, string> = {
    admin: random.uuid(),
    user: random.uuid(),
    anotherUser: random.uuid(),
    collaborator: random.uuid()
  };

  const usernames: Record<SuiteRole, string> = {
    admin: 'admin_user',
    user: 'regular_user',
    anotherUser: 'another_user',
    collaborator: 'collab_user'
  };

  const signed = await signSuiteSessions(container, ids, usernames);
  const tokens: Record<SuiteRole, string> = {
    admin: signed.admin.token,
    user: signed.user.token,
    anotherUser: signed.anotherUser.token,
    collaborator: signed.collaborator.token
  };

  return {
    app,
    httpServer,
    client,
    container,
    appContainer,
    environmentArranger,
    clock,
    requestLog,
    tokens,
    sessions: {
      admin: signed.admin.session,
      user: signed.user.session,
      anotherUser: signed.anotherUser.session,
      collaborator: signed.collaborator.session
    },
    ids,
    usernames,
    fakes,
    seeders: {
      family: FamilySeeder(httpServer, tokens.admin),
      plant: PlantSeeder(httpServer, tokens.admin),
      anomaly: AnomalySeeder(httpServer, tokens.admin),
      gardenInput: GardenInputSeeder(httpServer, tokens.admin),
      user: UserSeeder({
        authRepository: container.resolve<AuthRepository>('authRepository'),
        encrypter,
        oneTimeToken: container.resolve<OneTimeTokenTool>('oneTimeToken')
      })
    }
  };
};

type SuiteUserDoc = { _id: Binary | string } & Record<string, unknown>;

/** The accounts of the start-up tokens and the sessions that they name. */
export const seedSuiteUsers = async (db: Db): Promise<void> => {
  const usersCollection = db.collection<SuiteUserDoc>('users');
  const now = new Date();
  const suiteRes = suite();

  await Promise.all(
    SUITE_ROLES.map((role) => {
      const id = suiteRes.ids[role];
      const username = suiteRes.usernames[role];
      const email = SUITE_USERS[role].email;
      const roles = SUITE_USERS[role].roles;

      return usersCollection.updateOne(
        { _id: toMongoId(id) },
        {
          $setOnInsert: {
            _id: toMongoId(id),
            email,
            username,
            emailValidated: true,
            roles,
            metadata: {
              createdAt: now,
              createdBy: username,
              updatedAt: now,
              updatedBy: username
            },
            version: 0
          }
        },
        { upsert: true }
      );
    })
  );
  await Promise.all(
    SUITE_ROLES.map((role) =>
      storeSession(suiteRes.container, suiteRes.sessions[role])
    )
  );
};

class SuiteHolder {
  #resources: SuiteResources | undefined;

  get(): Readonly<SuiteResources> {
    if (!this.#resources) {
      throw new TypeError('Suite resources not started');
    }

    return this.#resources;
  }

  async start(): Promise<void> {
    if (this.#resources) {
      throw new TypeError('Suite resources already started');
    }

    this.#resources = await buildSuite();
  }

  async stop(): Promise<void> {
    if (!this.#resources) {
      return;
    }

    const { app, client, container } = this.#resources;

    try {
      await app.stop(container.resolve('logger'));
    } finally {
      this.#resources = undefined;
      await client.close();
    }
  }
}

const holder = new SuiteHolder();

export const startSuite = (): Promise<void> => holder.start();

export const suite = (): Readonly<SuiteResources> => holder.get();

export const suiteNow = (): Date => suite().clock.now();

export const stopSuite = (): Promise<void> => holder.stop();

interface ClearableCache {
  clear: () => void;
}

const isClearable = (value: unknown): value is ClearableCache =>
  typeof (value as { clear?: unknown }).clear === 'function';

export const resetSuiteCache = (): void => {
  const { container, appContainer } = suite();
  for (const current of new Set([container, appContainer])) {
    const cache: unknown = current.resolve('cacheRepository');
    if (isClearable(cache)) {
      cache.clear();
    }
  }
};
