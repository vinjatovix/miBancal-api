import { down } from '../../../migrations/scripts/20261207090000-anomalies-drop-favourable-conditions.js';

describe('anomalies drop favourable conditions migration', () => {
  it('says on the way down that only the backup holds the removed ranges', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(down()).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/backup/i));
    warn.mockRestore();
  });
});
