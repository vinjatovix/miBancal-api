import { readFileSync } from 'node:fs';

import {
  LOSS_QUERIES,
  lossQueryLines
} from '../../../src/apps/recovery/lossQueries.js';

const COPIED_AT = new Date('2026-12-25T03:15:00.123Z');
const AUTH = 'src/Contexts/Auth/application/useCases';
const SHARING = 'src/Contexts/Agro/LocationSharing/application/useCases';

const messagesIn = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(/logger\.info\('([^']+)'/g)].map(
    ([, message]) => message ?? ''
  );

/** The filter after the labels, applied as Loki does. */
const matches = (query: string, line: string): boolean => {
  const [, operator, text = ''] = /\} (\|[=~]) "(.+)"$/.exec(query) ?? [];

  return operator === '|~' ? new RegExp(text).test(line) : line.includes(text);
};

describe('queries for the changes that a recovery loses', () => {
  it.each([
    [`${AUTH}/RequestAccountDeletion.ts`, 'Deletion requests'],
    [`${AUTH}/UpdatePasswordLocal.ts`, 'Password changes'],
    [`${AUTH}/ResetPassword.ts`, 'Password changes'],
    [`${AUTH}/ChangeUserRoles.ts`, 'Role changes'],
    [`${SHARING}/AcceptLocationInvitation.ts`, 'Accesses'],
    [`${SHARING}/RevokeLocationEditor.ts`, 'Accesses'],
    [`${SHARING}/LeaveLocation.ts`, 'Accesses']
  ])('find what %s logs', (file, question) => {
    const found = LOSS_QUERIES.find((entry) =>
      entry.question.startsWith(question)
    );
    const messages = messagesIn(file);

    expect(messages).not.toEqual([]);
    expect(
      messages.filter((message) => matches(found?.query ?? '', message))
    ).toHaveLength(1);
  });

  it('look only at the API of production', () => {
    for (const { query } of LOSS_QUERIES) {
      expect(query).toMatch(
        /^\{deployment_environment_name="prod", service_name="agro-api"\}/
      );
    }
  });

  it('are printed with the time of the copy as their start', () => {
    const text = lossQueryLines(COPIED_AT, COPIED_AT).join('\n');

    expect(text).toContain('2026-12-25T03:15:00.123Z');
    for (const { question, query } of LOSS_QUERIES) {
      expect(text).toContain(question);
      expect(text).toContain(query);
    }
  });

  it.each([
    ['of 14 days', '2027-01-08T03:15:00.123Z', false],
    ['older than 14 days', '2027-01-08T03:15:00.124Z', true]
  ])(
    'warn that the logs do not reach a copy %s: %s, %s',
    (_case, now, isWarned) => {
      const text = lossQueryLines(COPIED_AT, new Date(now)).join('\n');

      expect(text.includes('WARNING')).toBe(isWarned);
    }
  );
});
