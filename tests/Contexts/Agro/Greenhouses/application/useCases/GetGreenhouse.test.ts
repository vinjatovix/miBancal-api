import { GetGreenhouse } from '../../../../../../src/Contexts/Agro/Greenhouses/application/useCases/GetGreenhouse.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { canvasFixture, type CanvasFixture } from '../canvasFixture.js';

describe('GetGreenhouse', () => {
  let canvas: CanvasFixture;
  let useCase: GetGreenhouse;

  beforeEach(() => {
    canvas = canvasFixture();
    useCase = new GetGreenhouse(canvas.dependencies);
  });

  const addressOf = (id: string) => ({
    id,
    locationId: canvas.location.id,
    userId: canvas.userId
  });

  it('returns the greenhouse of the location', async () => {
    const { id } = canvas.greenhouseAt();

    await expect(useCase.execute(addressOf(id))).resolves.toMatchObject({ id });
  });

  it('does not find a greenhouse through another user', async () => {
    const { id } = canvas.greenhouseAt();

    await expect(
      useCase.execute({ ...addressOf(id), userId: random.uuid() })
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });

  it('does not find a greenhouse that does not exist', async () => {
    await expect(
      useCase.execute(addressOf(random.uuid()))
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
