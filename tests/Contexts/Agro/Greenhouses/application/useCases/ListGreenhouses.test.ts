import { ListGreenhouses } from '../../../../../../src/Contexts/Agro/Greenhouses/application/useCases/ListGreenhouses.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { canvasFixture, type CanvasFixture } from '../canvasFixture.js';

describe('ListGreenhouses', () => {
  let canvas: CanvasFixture;
  let useCase: ListGreenhouses;

  beforeEach(() => {
    canvas = canvasFixture();
    useCase = new ListGreenhouses(canvas.dependencies);
  });

  it('lists the greenhouses of the location with the requested options', async () => {
    const { id } = canvas.greenhouseAt();
    const options = { pagination: { page: 1, limit: 10 } };

    const page = await useCase.execute(
      canvas.location.id,
      canvas.userId,
      options
    );

    expect(page.data.map((greenhouse) => greenhouse.id)).toEqual([id]);
    canvas.dependencies.greenhouseRepository.assertListCalledWith(
      canvas.location.id,
      canvas.userId,
      options
    );
  });

  it('refuses to list a location of another user', async () => {
    await expect(
      useCase.execute(canvas.location.id, random.uuid())
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
