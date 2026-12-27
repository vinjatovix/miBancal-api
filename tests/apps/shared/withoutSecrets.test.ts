import {
  mongoUriCredentials,
  withoutSecrets
} from '../../../src/apps/shared/index.js';
import { mongoServerError } from '../../shared/infrastructure/persistence/mongo/mongoDriverErrors.js';

const groupedFailure = (errors: Error[], message?: string): AggregateError =>
  new AggregateError(errors, message);

describe('withoutSecrets', () => {
  it('keeps what explains the failure', () => {
    const original = Object.assign(
      mongoServerError(263, 'Cannot run this in a transaction'),
      { codeName: 'OperationNotSupportedInTransaction' }
    );

    const safe = withoutSecrets(original, []);

    expect(safe.message).toBe(
      'MongoServerError (263, OperationNotSupportedInTransaction): Cannot run this in a transaction'
    );
    expect(safe.stack).toContain(safe.message);
    expect(safe.stack).toContain('withoutSecrets.test');
  });

  it('names a failure without a code', () => {
    expect(withoutSecrets(new TypeError('no route'), []).message).toBe(
      'TypeError: no route'
    );
  });

  it('gives the reasons of a failure that groups others', () => {
    const grouped = groupedFailure([
      new TypeError('refused ::1'),
      new TypeError('refused 127.0.0.1')
    ]);

    expect(withoutSecrets(grouped, []).message).toBe(
      'AggregateError: refused ::1; refused 127.0.0.1'
    );
  });

  it('describes a thrown value that is not an error', () => {
    expect(withoutSecrets('sekret', ['sekret']).message).not.toContain(
      'sekret'
    );
  });

  it('removes every secret from the text and from the stack', () => {
    const safe = withoutSecrets(
      new TypeError('reader:p%40ss failed; reader was refused with p@ss'),
      ['reader', 'p@ss', 'p%40ss', '']
    );

    expect(`${safe.message}${safe.stack}`).not.toMatch(/reader|p@ss|p%40ss/);
    expect(safe.message).toContain('was refused');
  });

  it('removes a whole password that contains the user', () => {
    const safe = withoutSecrets(new TypeError('refused agro-x9'), [
      'agro',
      'agro-x9'
    ]);

    expect(safe.message).toBe('TypeError: refused [REDACTED]');
  });

  it('removes a whole URI, also of another server', () => {
    const safe = withoutSecrets(
      new TypeError('cannot open mongodb+srv://other:word@db.example/agro now'),
      []
    );

    expect(safe.message).toBe('TypeError: cannot open [REDACTED] now');
  });
});

describe('mongoUriCredentials', () => {
  it('gives the user and the password, as written and decoded', () => {
    expect(
      mongoUriCredentials('mongodb://reader:p%40ss@db.example/agro')
    ).toEqual(['reader', 'reader', 'p%40ss', 'p@ss']);
  });

  it('gives nothing for a URI without them', () => {
    expect(mongoUriCredentials('mongodb://db.example/agro')).toEqual([]);
  });
});
