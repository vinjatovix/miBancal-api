import { REDACTED } from './fieldRules.js';

// The last domain label must be letters, so that a `package@1.2.3` path in a
// stack trace is not read as an address.
const EMAIL =
  /[\p{L}\p{N}_.%+'-]{1,64}(?:@|%40)(?:[\p{L}\p{N}-]{1,63}\.){1,8}\p{L}{2,63}/gu;
const JWT = /eyJ[\w-]{1,8192}\.[\w-]{1,8192}\.[\w-]{0,8192}/g;
const TOKEN_QUERY = /([?&#][\w.-]{0,64}token=)[^&#\s"']{1,8192}/gi;

export const maskText = (text: string): string =>
  text
    .replaceAll(TOKEN_QUERY, `$1${REDACTED}`)
    .replaceAll(JWT, REDACTED)
    .replaceAll(EMAIL, REDACTED);
