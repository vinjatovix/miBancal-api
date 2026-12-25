import { deleteRestored } from '../../../../src/apps/recovery/commands/index.js';
import { fakeServer } from '../__fixtures__/fakeServer.js';
import { fakeTerminal } from '../__fixtures__/fakeTerminal.js';

describe('deleteRestored', () => {
  it('deletes every restored database and no other', async () => {
    const server = fakeServer([
      'admin',
      'agro',
      'agro_restore',
      'agro_restore_old1',
      'agro_restored',
      'agro_restore_Old',
      'test-1'
    ]);
    const terminal = fakeTerminal();

    await expect(
      deleteRestored({ DBClient: server.asClient, terminal })
    ).resolves.toBe(0);

    expect([...server.names]).toEqual([
      'admin',
      'agro',
      'agro_restored',
      'agro_restore_Old',
      'test-1'
    ]);
    expect(terminal.printed).toEqual([
      'agro_restore is deleted',
      'agro_restore_old1 is deleted'
    ]);
  });

  it('says that there was nothing to delete', async () => {
    const terminal = fakeTerminal();

    await expect(
      deleteRestored({ DBClient: fakeServer(['agro']).asClient, terminal })
    ).resolves.toBe(0);
    expect(terminal.printed).toEqual(['There is no restored data']);
  });
});
