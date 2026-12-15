import { CreateGreenhouse } from '../../../../../../src/Contexts/Agro/Greenhouses/application/useCases/CreateGreenhouse.js';
import {
  DomainConflictException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { canvasFixture, type CanvasFixture } from '../canvasFixture.js';

describe('CreateGreenhouse', () => {
  let canvas: CanvasFixture;
  let useCase: CreateGreenhouse;

  beforeEach(() => {
    canvas = canvasFixture();
    useCase = new CreateGreenhouse(canvas.dependencies);
  });

  const input = (position?: { x: number; y: number }) => ({
    id: random.uuid(),
    locationId: canvas.location.id,
    userId: canvas.userId,
    name: 'Polytunnel',
    width: 600,
    height: 300,
    ...(position && { position })
  });

  it('stores an unplaced greenhouse without touching the canvas', async () => {
    const created = await useCase.execute(input(), 'grower');

    expect(created.position).toBeUndefined();
    expect(await canvas.locationVersion()).toBe(0);
  });

  it('turns the beds it covers into greenhouse beds and raises the location version', async () => {
    const inside = canvas.bedAt({ x: 50, y: 50 });
    const outside = canvas.bedAt({ x: 1000, y: 1000 });

    await useCase.execute(input({ x: 0, y: 0 }), 'grower');

    const { bedRepository } = canvas.dependencies;
    expect(bedRepository.getStored(inside.id)?.environment).toBe('greenhouse');
    expect(bedRepository.getStored(outside.id)?.environment).not.toBe(
      'greenhouse'
    );
    expect(await canvas.locationVersion()).toBe(1);
  });

  it.each([
    [
      'it overlaps another greenhouse',
      'greenhouseOverlap',
      (): unknown => canvas.greenhouseAt({ x: 100, y: 100 })
    ],
    [
      'a bed would cross its wall',
      'structureBoundary',
      (): unknown => canvas.bedAt({ x: 550, y: 50 })
    ]
  ])('writes nothing when %s', async (_case, conflictType, arrange) => {
    arrange();

    const execution = useCase.execute(input({ x: 0, y: 0 }), 'grower');

    await expect(execution).rejects.toMatchObject({ errors: { conflictType } });
    expect(canvas.dependencies.unitOfWork.runCount).toBe(0);
  });

  it('refuses an id that is already in use', async () => {
    const existing = canvas.greenhouseAt();

    await expect(
      useCase.execute({ ...input(), id: existing.id }, 'grower')
    ).rejects.toBeInstanceOf(DomainConflictException);
  });

  it('refuses a location of another user', async () => {
    await expect(
      useCase.execute({ ...input(), userId: random.uuid() }, 'grower')
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
