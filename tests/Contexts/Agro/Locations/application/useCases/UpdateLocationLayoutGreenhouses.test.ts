import { UpdateLocationLayout } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/UpdateLocationLayout.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import {
  canvasFixture,
  type CanvasFixture
} from '../../../Greenhouses/application/canvasFixture.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';

type Item = { id: string; position: { x: number; y: number } | null };

describe('UpdateLocationLayout with greenhouses', () => {
  let canvas: CanvasFixture;
  let useCase: UpdateLocationLayout;

  beforeEach(() => {
    canvas = canvasFixture();
    useCase = new UpdateLocationLayout({
      ...canvas.dependencies,
      plantInstanceRepository: new PlantInstanceRepositoryMock()
    });
  });

  const arrange = (beds: Item[], greenhouses: Item[]) =>
    useCase.execute(
      {
        locationId: canvas.location.id,
        userId: canvas.userId,
        beds,
        greenhouses
      },
      {
        id: canvas.userId,
        username: 'grower',
        email: random.email(),
        roles: ['user']
      },
      [0]
    );

  it('moves a greenhouse and its bed together in one write', async () => {
    const greenhouse = canvas.greenhouseAt({ x: 0, y: 0 });
    const bed = canvas.bedAt({ x: 50, y: 50 });

    const { layout } = await arrange(
      [{ id: bed.id, position: { x: 2050, y: 50 } }],
      [{ id: greenhouse.id, position: { x: 2000, y: 0 } }]
    );

    expect(layout.location.version).toBe(1);
    expect(layout.greenhouses).toEqual([
      expect.objectContaining({
        id: greenhouse.id,
        position: { x: 2000, y: 0 }
      })
    ]);
    expect(
      canvas.dependencies.bedRepository.getStored(bed.id)?.environment
    ).toBe('greenhouse');
  });

  it.each([
    ['structureBoundary', { x: 550, y: 50 }],
    ['greenhouseOverlap', undefined]
  ])('writes nothing on a %s conflict', async (conflictType, bedPosition) => {
    const first = canvas.greenhouseAt({ x: 0, y: 0 });
    const second = canvas.greenhouseAt();
    const bed = canvas.bedAt();

    const execution = arrange(
      bedPosition ? [{ id: bed.id, position: bedPosition }] : [],
      bedPosition ? [] : [{ id: second.id, position: first.position ?? null }]
    );

    await expect(execution).rejects.toMatchObject({ errors: { conflictType } });
    expect(canvas.dependencies.unitOfWork.runCount).toBe(0);
  });

  it('turns a bed left out of the batch into a greenhouse bed', async () => {
    const greenhouse = canvas.greenhouseAt();
    const bed = canvas.bedAt({ x: 50, y: 50 });

    await arrange([], [{ id: greenhouse.id, position: { x: 0, y: 0 } }]);

    expect(
      canvas.dependencies.bedRepository.getStored(bed.id)?.environment
    ).toBe('greenhouse');
  });

  it('takes a greenhouse off the canvas and leaves its bed as it is', async () => {
    const greenhouse = canvas.greenhouseAt({ x: 0, y: 0 });
    const bed = canvas.bedAt({ x: 50, y: 50 });
    const before = canvas.dependencies.bedRepository.getStoredPrimitives(
      bed.id
    );

    const { layout } = await arrange(
      [],
      [{ id: greenhouse.id, position: null }]
    );

    expect(layout.greenhouses[0]?.position).toBeNull();
    expect(
      canvas.dependencies.bedRepository.getStoredPrimitives(bed.id)
    ).toEqual(before);
  });

  it('does not find a greenhouse of another location', async () => {
    await expect(
      arrange([], [{ id: random.uuid(), position: null }])
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
