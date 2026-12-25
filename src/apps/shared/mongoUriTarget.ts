import { MongoClient } from 'mongodb';

import { createError } from '../../shared/errors/index.js';

export type MongoUriTarget = {
  host: string;
  database: string;
};

const URI =
  /^mongodb(?:\+srv)?:\/\/(?:[^/?@]*@)?(?<host>[^/?@]+)(?:\/(?<database>[^/?@]*))?(?:\?[^@]*)?$/;
const STANDARD_SCHEME = 'mongodb://';
const LOCAL_SERVER = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;
const DATABASE_NAME = /^[\w-]+$/;
const INTERNAL_DATABASES: ReadonlySet<string> = new Set([
  'admin',
  'local',
  'config'
]);

const refuse = (variable: string, rule: string): never => {
  throw createError.internal(`${variable} ${rule}`);
};

const assertDriverAccepts = (variable: string, uri: string): void => {
  try {
    new MongoClient(uri);
  } catch {
    // The text of the driver can hold the user, so it is not kept.
    refuse(
      variable,
      'has an option or a character that MongoDB does not accept'
    );
  }
};

const partsOf = (
  variable: string,
  uri: string
): { host: string; database: string | undefined } => {
  const { host, database } = URI.exec(uri)?.groups ?? {};
  if (host === undefined) {
    return refuse(
      variable,
      'must be a MongoDB URI, with the special characters of the password escaped'
    );
  }

  return { host, database };
};

/**
 * Where a URI points to, without its credentials. A character without its
 * escape could make a part of the password look like the host, so any doubt
 * refuses the URI. The messages never show a part of it.
 */
export const mongoUriTarget = (
  variable: string,
  uri: string
): MongoUriTarget => {
  const { host, database } = partsOf(variable, uri);
  if (!database) {
    return refuse(
      variable,
      'must have the name of the database after the server: mongodb://<server>/<database>'
    );
  }
  if (!DATABASE_NAME.test(database) || INTERNAL_DATABASES.has(database)) {
    return refuse(variable, 'must name a database of the application');
  }
  assertDriverAccepts(variable, uri);

  return { host, database };
};

/**
 * The server of a URI that points only to this computer. A list is refused: the
 * driver would follow it to the servers that the replica set names.
 */
export const localMongoUriHost = (variable: string, uri: string): string => {
  const { host } = partsOf(variable, uri);
  const isLocal = uri.startsWith(STANDARD_SCHEME) && LOCAL_SERVER.test(host);
  if (!isLocal) {
    return refuse(
      variable,
      'must point to one server of this computer: localhost, 127.0.0.1 or [::1], without mongodb+srv'
    );
  }
  assertDriverAccepts(variable, uri);

  return host;
};
