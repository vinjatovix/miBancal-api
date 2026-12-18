import { UpdateGreenhouse } from '../../../../../../src/Contexts/Agro/Greenhouses/application/useCases/UpdateGreenhouse.js';
import {
  DomainStaleVersionException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { canvasFixture, type CanvasFixture } from '../canvasFixture.js';

describe('UpdateGreenhouse', () => {
  let canvas: CanvasFixture;
  let useCase: UpdateGreenhouse;

  beforeEach(() => {
    canvas = canvasFixture();
    useCase = new UpdateGreenhouse(canvas.dependencies);
  });

  const update = (
    id: string,
    changes: {
      name?: string;
      width?: number;
      position?: { x: number; y: number } | null;
      rotation?: number;
    },
    expectedVersions = [0]
  ) =>
    useCase.execute(
      {
        id,
        locationId: canvas.location.id,
        userId: canvas.userId,
        ...changes
      },
      'grower',
      expectedVersions
    );

  it('renames without raising the location version', async () => {
    const { id } = canvas.greenhouseAt({ x: 0, y: 0 });

    const updated = await update(id, { name: 'South tunnel' });

    expect(updated.name.value).toBe('South tunnel');
    expect(await canvas.locationVersion()).toBe(0);
  });

  it('takes in the beds it moves over', async () => {
    const { id } = canvas.greenhouseAt({ x: 0, y: 0 });
    const bed = canvas.bedAt({ x: 1050, y: 1050 });

    await update(id, { position: { x: 1000, y: 1000 } });

    expect(
      canvas.dependencies.bedRepository.getStored(bed.id)?.environment
    ).toBe('greenhouse');
    expect(await canvas.locationVersion()).toBe(1);
  });

  it('refuses a resize that leaves a bed across the wall', async () => {
    const { id } = canvas.greenhouseAt({ x: 0, y: 0 });
    canvas.bedAt({ x: 400, y: 50 });

    await expect(update(id, { width: 450 })).rejects.toMatchObject({
      errors: { conflictType: 'structureBoundary' }
    });
    expect(canvas.dependencies.unitOfWork.runCount).toBe(0);
  });

  it('unplaces on a null position', async () => {
    const { id } = canvas.greenhouseAt({ x: 0, y: 0 });

    const updated = await update(id, { position: null });

    expect(updated.position).toBeUndefined();
    expect(await canvas.locationVersion()).toBe(1);
  });

  it('leaves the beds inside as they are when it is unplaced', async () => {
    const { id } = canvas.greenhouseAt({ x: 0, y: 0 });
    const bed = canvas.bedAt({ x: 50, y: 50 });
    const before = canvas.dependencies.bedRepository.getStoredPrimitives(
      bed.id
    );

    await update(id, { position: null });

    expect(canvas.dependencies.bedRepository.canvasStateCalls.flat()).toEqual(
      []
    );
    expect(
      canvas.dependencies.bedRepository.getStoredPrimitives(bed.id)
    ).toEqual(before);
  });

  it('refuses a rotation for an unplaced greenhouse', async () => {
    const { id } = canvas.greenhouseAt();

    await expect(update(id, { rotation: 90 })).rejects.toBeInstanceOf(
      InvalidArgumentException
    );
  });

  it('refuses a stale version', async () => {
    const { id } = canvas.greenhouseAt();

    await expect(update(id, { name: 'Late' }, [7])).rejects.toBeInstanceOf(
      DomainStaleVersionException
    );
  });
});
