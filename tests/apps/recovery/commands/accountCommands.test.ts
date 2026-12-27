import {
  cancelPasswords,
  markDeletions
} from '../../../../src/apps/recovery/commands/index.js';
import { CancelAccountPasswords } from '../../../../src/Contexts/Auth/application/services/CancelAccountPasswords.js';
import { MarkAccountsForDeletion } from '../../../../src/Contexts/Auth/application/services/MarkAccountsForDeletion.js';
import { AuthRepositoryMock } from '../../../Contexts/Auth/__mocks__/AuthRepositoryMock.js';
import { UserMother } from '../../../Contexts/Auth/domain/mothers/UserMother.js';
import { fakeTerminal } from '../__fixtures__/fakeTerminal.js';

const TARGET = { host: 'new.example', database: 'agro' };
const CONFIRMATION = 'new.example/agro';
const clock = (): Date => new Date('2026-12-25T10:00:00.000Z');

const buildHarness = (answers: string[], isInteractive = true) => {
  const authRepository = new AuthRepositoryMock();
  authRepository.setStoredUser(UserMother.active());
  const terminal = fakeTerminal(answers, isInteractive);

  return {
    authRepository,
    terminal,
    commands: {
      markDeletions: (ids: string[]) =>
        markDeletions(
          {
            markAccountsForDeletion: new MarkAccountsForDeletion({
              authRepository,
              clock
            }),
            target: TARGET,
            terminal
          },
          ids
        ),
      cancelPasswords: (ids: string[]) =>
        cancelPasswords(
          {
            cancelAccountPasswords: new CancelAccountPasswords({
              authRepository,
              clock
            }),
            target: TARGET,
            terminal
          },
          ids
        )
    }
  };
};

describe.each([
  ['markDeletions', /erases them for ever/],
  ['cancelPasswords', /lose their password and every open session/]
] as const)('%s', (command, effect) => {
  it('says how many accounts it found before it asks, and the result of each one after it writes', async () => {
    const { terminal, authRepository, commands } = buildHarness([CONFIRMATION]);

    await expect(commands[command](['first', 'second'])).resolves.toBe(0);

    expect(terminal.printed[0]).toBe('Accounts found: 2 of 2');
    expect(terminal.printed[1]).toMatch(effect);
    expect(terminal.printed.slice(-2)).toEqual([
      'first: changed',
      'second: changed'
    ]);
    expect(authRepository.updateCount()).toBe(2);
  });

  it.each(['agro', 'old.example/agro', ''])(
    'writes nothing when the owner types "%s"',
    async (answer) => {
      const { authRepository, commands } = buildHarness([answer]);

      await expect(commands[command](['first'])).rejects.toThrow(
        /Nothing was written/
      );
      authRepository.assertNotWritten();
    }
  );

  it('refuses to run without a terminal', async () => {
    const { authRepository, commands } = buildHarness([CONFIRMATION], false);

    await expect(commands[command](['first'])).rejects.toThrow(/terminal/);
    authRepository.assertNotWritten();
  });

  it('ends with 1 when an account does not exist', async () => {
    const { terminal, authRepository, commands } = buildHarness([CONFIRMATION]);
    authRepository.setSearchByIdResult(null);

    await expect(commands[command](['missing'])).resolves.toBe(1);
    expect(terminal.printed.at(-1)).toBe('missing: notFound');
  });

  it('ends with 1 when another change got ahead, and still writes the others', async () => {
    const { terminal, authRepository, commands } = buildHarness([CONFIRMATION]);
    authRepository.setUpdateOutcomes('stale', 'written');

    await expect(commands[command](['first', 'second'])).resolves.toBe(1);
    expect(terminal.printed.slice(-2)).toEqual([
      'first: conflict',
      'second: changed'
    ]);
  });
});
