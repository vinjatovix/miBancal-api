import { GetLocationLayout } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/GetLocationLayout.js';
import {
  canvasFixture,
  type CanvasFixture
} from '../../../Greenhouses/application/canvasFixture.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';

describe('GetLocationLayout with greenhouses', () => {
  let canvas: CanvasFixture;
  let useCase: GetLocationLayout;

  beforeEach(() => {
    canvas = canvasFixture();
    useCase = new GetLocationLayout({
      ...canvas.dependencies,
      plantInstanceRepository: new PlantInstanceRepositoryMock()
    });
  });

  const read = () => useCase.execute(canvas.location.id, canvas.userId);

  it('lists placed and unplaced greenhouses', async () => {
    const placed = canvas.greenhouseAt({ x: 0, y: 0 });
    const unplaced = canvas.greenhouseAt();

    const { layout } = await read();

    expect(layout.greenhouses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: placed.id, position: { x: 0, y: 0 } }),
        expect.objectContaining({ id: unplaced.id, position: null })
      ])
    );
  });

  it('gives a new tag when a greenhouse is added', async () => {
    const { digest } = await read();
    canvas.greenhouseAt();

    expect((await read()).digest).not.toBe(digest);
  });
});
