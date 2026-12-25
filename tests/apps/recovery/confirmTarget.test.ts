import { confirmTarget } from '../../../src/apps/recovery/confirmTarget.js';
import { fakeTerminal } from './__fixtures__/fakeTerminal.js';

const TARGET = { host: 'new.example:27017', database: 'agro' };

describe('confirmTarget', () => {
  it.each(['new.example:27017/agro', '  new.example:27017/agro '])(
    'continues when the owner types the server and the database: "%s"',
    async (answer) => {
      const terminal = fakeTerminal([answer]);

      await expect(confirmTarget(TARGET, terminal)).resolves.toBeUndefined();
      expect(terminal.text()).toContain('new.example:27017/agro');
    }
  );

  it.each([
    'agro',
    'old.example:27017/agro',
    'new.example:27017/other',
    'New.example:27017/agro',
    'yes',
    ''
  ])('refuses "%s"', async (answer) => {
    await expect(confirmTarget(TARGET, fakeTerminal([answer]))).rejects.toThrow(
      /Nothing was written/
    );
  });

  it('refuses when the input ends without an answer', async () => {
    await expect(confirmTarget(TARGET, fakeTerminal())).rejects.toThrow(
      /Nothing was written/
    );
  });

  it('refuses without a terminal, and asks nothing', async () => {
    const terminal = fakeTerminal(['new.example:27017/agro'], false);

    await expect(confirmTarget(TARGET, terminal)).rejects.toThrow(/terminal/);
    expect(terminal.questions).toEqual([]);
  });

  it('prints only what it receives as the target, without credentials', async () => {
    const terminal = fakeTerminal(['new.example:27017/agro']);
    const withCredential = {
      ...TARGET,
      mongoUri: 'mongodb://owner:sekret@new.example:27017/agro'
    };

    await confirmTarget(withCredential, terminal);

    expect([...terminal.printed, ...terminal.questions].join()).not.toMatch(
      /owner:|sekret/
    );
  });
});
