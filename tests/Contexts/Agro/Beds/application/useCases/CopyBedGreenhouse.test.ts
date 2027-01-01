import { CopyBed } from '../../../../../../src/Contexts/Agro/Beds/application/useCases/CopyBed.js';
import { random } from '../../../../shared/fixtures/random.js';
import {
  canvasFixture,
  type CanvasFixture
} from '../../../Greenhouses/application/canvasFixture.js';
import { CropStartLogMock } from '../../../PlantInstances/__mocks__/CropStartLogMock.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { SeedLotLookupMock } from '../../../PlantInstances/__mocks__/SeedLotLookupMock.js';
import { CopyBedInputMother } from '../mothers/CopyBedInputMother.js';

describe('CopyBed next to greenhouses', () => {
  let canvas: CanvasFixture;
  let useCase: CopyBed;

  beforeEach(() => {
    canvas = canvasFixture();
    canvas.greenhouseAt({ x: 0, y: 0 });
    useCase = new CopyBed({
      ...canvas.dependencies,
      plantInstanceRepository: new PlantInstanceRepositoryMock(),
      seedLotLookup: new SeedLotLookupMock(),
      cropStartLog: new CropStartLogMock(),
      clock: () => new Date()
    });
  });

  const copyTo = (bedId: string, position: { x: number; y: number }) =>
    useCase.execute(
      CopyBedInputMother.create({
        bedId,
        copies: [{ id: random.uuid(), position }]
      }),
      {
        id: canvas.userId,
        username: 'grower',
        email: random.email(),
        roles: ['user']
      }
    );

  it('makes a copy placed inside a greenhouse bed', async () => {
    const bed = canvas.bedAt({ x: 1000, y: 1000 });

    const { copies } = await copyTo(bed.id, { x: 50, y: 50 });

    expect(copies[0]?.bed.environment).toBe('greenhouse');
  });

  it('refuses a copy across a greenhouse wall', async () => {
    const bed = canvas.bedAt({ x: 1000, y: 1000 });

    await expect(copyTo(bed.id, { x: 550, y: 50 })).rejects.toMatchObject({
      errors: { conflictType: 'structureBoundary', copyIndex: '0' }
    });
  });
});
