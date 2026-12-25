import { mongoUriTarget } from '../../../src/apps/shared/index.js';

const VARIABLE = 'SOME_MONGO_URI';

const failureFor = (uri: string): string => {
  try {
    mongoUriTarget(VARIABLE, uri);
  } catch (error: unknown) {
    return error instanceof Error ? `${error.message}\n${error.stack}` : '';
  }
  throw new TypeError('The URI was accepted');
};

describe('mongoUriTarget', () => {
  it.each([
    ['mongodb://localhost:27017/agro', 'localhost:27017', 'agro'],
    ['mongodb+srv://cluster.example.net/agro', 'cluster.example.net', 'agro'],
    [
      'mongodb://a.example:1,b.example:2/agro?replicaSet=rs0',
      'a.example:1,b.example:2',
      'agro'
    ],
    ['mongodb://[::1]:27017/agro', '[::1]:27017', 'agro'],
    [
      'mongodb://reader:p%40ss%2Fword@db.example/agro-prod?authSource=admin',
      'db.example',
      'agro-prod'
    ]
  ])('gives the server and the database of %s', (uri, host, database) => {
    expect(mongoUriTarget(VARIABLE, uri)).toEqual({ host, database });
  });

  it.each([
    'mongodb://reader:sekret@db.example',
    'mongodb://reader:sekret@db.example/',
    'mongodb://reader:sekret@db.example/?retryWrites=true',
    'mongodb+srv://reader:sekret@db.example/?appName=Cluster0'
  ])('refuses %s, which names no database', (uri) => {
    const failure = failureFor(uri);

    expect(failure).toContain(VARIABLE);
    expect(failure).toMatch(/name of the database/);
    expect(failure).not.toMatch(/reader|sekret/);
  });

  it.each(['admin', 'local', 'config'])(
    'refuses the internal database %s',
    (database) => {
      expect(failureFor(`mongodb://db.example/${database}`)).toContain(
        VARIABLE
      );
    }
  );

  it.each([
    '',
    'not a uri reader sekret',
    'https://reader:sekret@db.example/agro',
    'mongodb://reader:se@kret@db.example/agro',
    'mongodb://reader:se/kret@db.example/agro',
    'mongodb://reader:123/kret@db.example/agro',
    'mongodb://reader:se?kret@db.example/agro',
    'mongodb://reader:se%kret@db.example/agro',
    'mongodb://reader:sekret@db.example/agro?unknownOption=sekret',
    'mongodb+srv://reader:sekret@a.example,b.example/agro',
    'mongodb://reader:sekret@db.example/some/agro'
  ])('refuses "%s" without showing any part of it', (uri) => {
    const failure = failureFor(uri);

    expect(failure).toContain(VARIABLE);
    expect(failure).not.toMatch(/reader|kret|sekret|db\.example/);
  });
});
