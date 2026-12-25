import { isUnresumableChangeStreamError } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/mongoErrorCodes.js';
import {
  labelledMongoServerError,
  transientTransactionError
} from '../../../../../shared/infrastructure/persistence/mongo/mongoDriverErrors.js';

const mongoError = (props: {
  code?: number;
  codeName?: string;
}): Error & { code?: number; codeName?: string } =>
  Object.assign(new Error('mongo error'), props);

describe('isUnresumableChangeStreamError', () => {
  it.each([
    [9, 'a malformed position'],
    [15, 'a malformed position'],
    [136, 'a position lost in a capped collection'],
    [260, 'an invalid position'],
    [280, 'a position of another cluster'],
    [286, 'a position older than the history'],
    [40647, 'a malformed position']
  ])('classifies code %i, %s, as unresumable', (code) => {
    expect(isUnresumableChangeStreamError(mongoError({ code }))).toBe(true);
  });

  it('classifies by the label of the server when the code is not known', () => {
    expect(
      isUnresumableChangeStreamError(
        labelledMongoServerError('NonResumableChangeStreamError', 999)
      )
    ).toBe(true);
  });

  it('classifies by codeName when the numeric code is absent', () => {
    expect(
      isUnresumableChangeStreamError(
        mongoError({ codeName: 'ChangeStreamHistoryLost' })
      )
    ).toBe(true);
  });

  it.each([
    [6, 'HostUnreachable'],
    [89, 'NetworkTimeout'],
    [91, 'ShutdownInProgress'],
    [189, 'PrimarySteppedDown'],
    [10107, 'NotWritablePrimary'],
    [13, 'Unauthorized'],
    [18, 'AuthenticationFailed'],
    [43, 'CursorNotFound']
  ])('does not classify code %i, %s, as unresumable', (code, codeName) => {
    expect(isUnresumableChangeStreamError(mongoError({ code, codeName }))).toBe(
      false
    );
  });

  it('does not classify an error with another label as unresumable', () => {
    expect(isUnresumableChangeStreamError(transientTransactionError())).toBe(
      false
    );
  });

  it('does not rely on message text', () => {
    expect(
      isUnresumableChangeStreamError(
        new Error('ChangeStreamHistoryLost: oplog rotated')
      )
    ).toBe(false);
  });

  it.each([null, undefined, 'error', 42])(
    'returns false for the non-object value %p',
    (value) => {
      expect(isUnresumableChangeStreamError(value)).toBe(false);
    }
  );
});
