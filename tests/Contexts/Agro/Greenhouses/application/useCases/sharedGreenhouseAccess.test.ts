import {
  CreateGreenhouse,
  DeleteGreenhouse,
  GetGreenhouse,
  ListGreenhouses,
  UpdateGreenhouse
} from '../../../../../../src/Contexts/Agro/Greenhouses/application/useCases/index.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainNotFoundException,
  DomainConflictException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { GreenhouseRepositoryMock } from '../../__mocks__/GreenhouseRepositoryMock.js';
import { GreenhouseFactory } from '../../domain/mothers/GreenhouseFactory.js';

const CURRENT = [0];

describe('greenhouse use cases in a shared garden', () => {
  let garden: SharedGarden;
  let greenhouseRepository: GreenhouseRepositoryMock;

  const dependencies = () => ({
    ...garden,
    greenhouseRepository,
    unitOfWork: new UnitOfWorkMock()
  });

  const greenhouseIn = (location: Location) => {
    const greenhouse = GreenhouseFactory.create({
      userId: location.userId,
      locationId: location.id
    });
    greenhouseRepository.addToStorage(greenhouse);

    return greenhouse;
  };

  const actionsOf = (user: UserSessionInfo, location: Location) => {
    const address = {
      id: greenhouseIn(location).id,
      locationId: location.id,
      userId: user.id
    };

    return {
      create: () =>
        new CreateGreenhouse(dependencies()).execute(
          {
            ...address,
            id: random.uuid(),
            name: 'Invernadero',
            width: 300,
            height: 300
          },
          user.username
        ),
      read: () => new GetGreenhouse(dependencies()).execute(address),
      list: () =>
        new ListGreenhouses(dependencies()).execute(location.id, user.id),
      rename: () =>
        new UpdateGreenhouse(dependencies()).execute(
          { ...address, name: 'Túnel' },
          user.username,
          CURRENT
        ),
      remove: () =>
        new DeleteGreenhouse(dependencies()).execute(
          address,
          user.username,
          CURRENT
        )
    };
  };

  beforeEach(() => {
    garden = new SharedGarden();
    greenhouseRepository = new GreenhouseRepositoryMock();
  });

  it('stores the greenhouse of an editor as the owner’s, with the editor as author', async () => {
    const created = await actionsOf(garden.editor, garden.shared).create();

    expect(created.userId).toBe(garden.owner.id);
    expect(created.metadata.createdBy).toBe(garden.editor.username);
  });

  it('lets an editor delete a greenhouse of the owner', async () => {
    const { read, remove } = actionsOf(garden.editor, garden.shared);

    await remove();

    await expect(read()).rejects.toThrow(DomainNotFoundException);
  });

  it('lets an editor read, list and rename the greenhouses of the owner', async () => {
    const { read, list, rename } = actionsOf(garden.editor, garden.shared);

    const { id, userId } = await read();
    expect(userId).toBe(garden.owner.id);
    expect((await list()).data.map((greenhouse) => greenhouse.id)).toEqual([
      id
    ]);
    expect((await rename()).metadata.updatedBy).toBe(garden.editor.username);
  });

  describe('on the canvas of the owner', () => {
    const placedGreenhouse = () => {
      const greenhouse = GreenhouseFactory.placed({
        userId: garden.shared.userId,
        locationId: garden.shared.id
      });
      greenhouseRepository.addToStorage(greenhouse);

      return greenhouse;
    };

    const bedAt = (x: number, y: number) =>
      garden.addBed(garden.shared, {
        width: PositiveNumber.create(100),
        height: PositiveNumber.create(100),
        bedType: 'container',
        environment: 'outdoor',
        position: { x, y },
        rotation: 0
      });

    const change = (
      id: string,
      changes: { width?: number; position?: { x: number; y: number } }
    ) =>
      new UpdateGreenhouse(dependencies()).execute(
        {
          id,
          locationId: garden.shared.id,
          userId: garden.editor.id,
          ...changes
        },
        garden.editor.username,
        CURRENT
      );

    it('takes in the beds that an editor moves a greenhouse over', async () => {
      const { id } = placedGreenhouse();
      const bed = bedAt(1050, 1050);

      await change(id, { position: { x: 1000, y: 1000 } });

      expect(garden.bedRepository.getStored(bed.id)?.environment).toBe(
        'greenhouse'
      );
    });

    it('refuses an editor a wall across a bed of the owner', async () => {
      const { id } = placedGreenhouse();
      bedAt(450, 0);

      await expect(change(id, { width: 500 })).rejects.toThrow(
        DomainConflictException
      );
      greenhouseRepository.assertUpdateNotCalled();
    });

    it('refuses an editor a new greenhouse with a wall across a bed of the owner', async () => {
      bedAt(250, 0);

      await expect(
        new CreateGreenhouse(dependencies()).execute(
          {
            id: random.uuid(),
            locationId: garden.shared.id,
            userId: garden.editor.id,
            name: 'Invernadero',
            width: 300,
            height: 300,
            position: { x: 0, y: 0 }
          },
          garden.editor.username
        )
      ).rejects.toThrow(DomainConflictException);
    });

    it('leaves the beds as they are when an editor deletes their greenhouse', async () => {
      const { id } = placedGreenhouse();
      const bed = bedAt(50, 50);

      await new DeleteGreenhouse(dependencies()).execute(
        { id, locationId: garden.shared.id, userId: garden.editor.id },
        garden.editor.username,
        CURRENT
      );

      expect(greenhouseRepository.getStored(id)?.isDeleted()).toBe(true);
      expect(garden.bedRepository.getStored(bed.id)).toEqual(bed);
    });
  });

  it('finds nothing for a stranger or in an unshared location of the owner', async () => {
    const attempts = [
      ...Object.values(actionsOf(garden.stranger, garden.shared)),
      ...Object.values(actionsOf(garden.editor, garden.unshared))
    ];

    for (const attempt of attempts) {
      await expect(attempt()).rejects.toThrow(DomainNotFoundException);
    }
  });
});
