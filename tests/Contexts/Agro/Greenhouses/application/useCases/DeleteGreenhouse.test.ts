import { DeleteGreenhouse } from '../../../../../../src/Contexts/Agro/Greenhouses/application/useCases/DeleteGreenhouse.js';
import {
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { canvasFixture, type CanvasFixture } from '../canvasFixture.js';

describe('DeleteGreenhouse', () => {
  let canvas: CanvasFixture;
  let useCase: DeleteGreenhouse;

  beforeEach(() => {
    canvas = canvasFixture();
    useCase = new DeleteGreenhouse(canvas.dependencies);
  });

  const remove = (id: string, expectedVersions = [0]) =>
    useCase.execute(
      { id, locationId: canvas.location.id, userId: canvas.userId },
      'grower',
      expectedVersions
    );

  it.each([
    ['placed', { x: 0, y: 0 }, 1],
    ['unplaced', undefined, 0]
  ])(
    'deletes a %s greenhouse and leaves the location at version %i',
    async (_case, position, version) => {
      const { id } = canvas.greenhouseAt(position);

      await remove(id);

      expect(
        canvas.dependencies.greenhouseRepository.getStored(id)?.isDeleted()
      ).toBe(true);
      expect(await canvas.locationVersion()).toBe(version);
    }
  );

  it('leaves the beds inside as they are', async () => {
    const { id } = canvas.greenhouseAt({ x: 0, y: 0 });
    const bed = canvas.bedAt({ x: 50, y: 50 });
    const before = canvas.dependencies.bedRepository.getStoredPrimitives(
      bed.id
    );

    await remove(id);

    expect(canvas.dependencies.bedRepository.canvasStateCalls).toEqual([]);
    expect(
      canvas.dependencies.bedRepository.getStoredPrimitives(bed.id)
    ).toEqual(before);
  });

  it('refuses a stale version', async () => {
    const { id } = canvas.greenhouseAt();

    await expect(remove(id, [3])).rejects.toBeInstanceOf(
      DomainStaleVersionException
    );
  });

  it('does not find a greenhouse that does not exist', async () => {
    await expect(remove(random.uuid())).rejects.toBeInstanceOf(
      DomainNotFoundException
    );
  });
});
