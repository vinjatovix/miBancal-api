import type { LoadedCollection } from '../../../../../src/Contexts/Backups/application/index.js';
import { LoadDatabaseCopy } from '../../../../../src/Contexts/Backups/application/services/LoadDatabaseCopy.js';
import {
  CopyLoadFailedException,
  IncompleteCopyException,
  TargetNotEmptyException
} from '../../../../../src/Contexts/Backups/domain/index.js';
import { copyContent } from '../../__fixtures__/copies.js';

const NAME = 'agro-20261225T031500Z-1f2e3d4c.tar.gz.age';
const LOADED: LoadedCollection[] = [
  { name: 'users', documents: 2, indexes: 1 }
];

const buildHarness = () => {
  const steps: string[] = [];
  const content = copyContent();
  const open = jest.fn((_name?: string) => {
    steps.push('open');
    return Promise.resolve({ name: NAME, ...content });
  });
  const assertTargetIsEmpty = jest.fn(() => {
    steps.push('check target');
    return Promise.resolve();
  });
  const load = jest.fn(() => {
    steps.push('load');
    return Promise.resolve(LOADED);
  });
  const service = new LoadDatabaseCopy({
    openDatabaseCopy: { execute: open },
    copyLoader: { assertTargetIsEmpty, load }
  });

  return { service, steps, content, open, assertTargetIsEmpty, load };
};

describe('LoadDatabaseCopy', () => {
  it('verifies the whole copy, then the target, and only then writes', async () => {
    const { service, steps, content, open, load } = buildHarness();

    const result = await service.execute({
      copyName: NAME,
      beforeWrite: () => {
        steps.push('before the write');
        return Promise.resolve();
      }
    });

    expect(steps).toEqual(['open', 'before the write', 'check target', 'load']);
    expect(open).toHaveBeenCalledWith(NAME);
    expect(load).toHaveBeenCalledWith(content.collections);
    expect(result).toEqual({
      name: NAME,
      manifest: content.manifest,
      loaded: LOADED
    });
  });

  it('writes nothing when the copy is not complete', async () => {
    const { service, steps, open, load } = buildHarness();
    open.mockRejectedValue(new IncompleteCopyException('test'));
    const beforeWrite = jest.fn();

    await expect(service.execute({ beforeWrite })).rejects.toBeInstanceOf(
      IncompleteCopyException
    );
    expect(beforeWrite).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    expect(steps).toEqual([]);
  });

  it('writes nothing when the step before the write refuses', async () => {
    const { service, load } = buildHarness();
    const refusal = new TypeError('refused');

    await expect(
      service.execute({ beforeWrite: () => Promise.reject(refusal) })
    ).rejects.toBe(refusal);
    expect(load).not.toHaveBeenCalled();
  });

  it('writes nothing in a target that has collections', async () => {
    const { service, assertTargetIsEmpty, load } = buildHarness();
    assertTargetIsEmpty.mockRejectedValue(new TargetNotEmptyException());

    await expect(service.execute()).rejects.toBeInstanceOf(
      TargetNotEmptyException
    );
    expect(load).not.toHaveBeenCalled();
  });

  it('says that the target is incomplete when the load stops half way', async () => {
    const { service, load } = buildHarness();
    load.mockRejectedValue(new CopyLoadFailedException('beds', 'test'));

    await expect(service.execute()).rejects.toThrow(/beds.*incomplete/);
  });
});
