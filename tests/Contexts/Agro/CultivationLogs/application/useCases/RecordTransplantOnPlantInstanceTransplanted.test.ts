import type { RecordCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/RecordCultivationLogEntry.js';
import { RecordTransplantOnPlantInstanceTransplanted } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/RecordTransplantOnPlantInstanceTransplanted.js';
import { PlantInstanceTransplanted } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/PlantInstanceTransplanted.js';

describe('RecordTransplantOnPlantInstanceTransplanted', () => {
  let executeMock: jest.Mock;
  let useCase: RecordTransplantOnPlantInstanceTransplanted;

  beforeEach(() => {
    executeMock = jest.fn().mockResolvedValue(undefined);
    const recordCultivationLogEntry = {
      execute: executeMock
    } as unknown as RecordCultivationLogEntry;

    useCase = new RecordTransplantOnPlantInstanceTransplanted({
      recordCultivationLogEntry
    });
  });

  it('records a transplant cultivation log entry when a crop is transplanted', async () => {
    const event = new PlantInstanceTransplanted({
      plantInstanceId: '01a29fc8-f180-7554-bf58-6dd2dba8da5c',
      ownerId: '01a29fc8-f176-7689-9023-4c0d0b4af870',
      fromBedId: '01a29fc8-f176-7689-9023-5dd1db0c5536',
      toBedId: '01a29fc8-f176-7689-9023-517d214ebdf3',
      toSeedbed: false,
      transplantedAt: '2026-11-01',
      transplantedBy: 'test-user'
    });

    await useCase.execute(event);

    expect(executeMock).toHaveBeenCalledTimes(1);
    expect(executeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: '01a29fc8-f176-7689-9023-4c0d0b4af870',
        recordedBy: 'test-user',
        scope: 'instance',
        plantInstanceId: '01a29fc8-f180-7554-bf58-6dd2dba8da5c',
        type: 'transplant',
        date: '2026-11-01',
        details: {
          fromBedId: '01a29fc8-f176-7689-9023-5dd1db0c5536',
          toBedId: '01a29fc8-f176-7689-9023-517d214ebdf3'
        }
      })
    );
  });

  it('writes nothing when the move is to a seedbed', async () => {
    const event = new PlantInstanceTransplanted({
      plantInstanceId: '01a29fc8-f180-7554-bf58-6dd2dba8da5c',
      ownerId: '01a29fc8-f176-7689-9023-4c0d0b4af870',
      fromBedId: '01a29fc8-f176-7689-9023-5dd1db0c5536',
      toBedId: '01a29fc8-f176-7689-9023-517d214ebdf3',
      toSeedbed: true,
      transplantedAt: '2026-11-01',
      transplantedBy: 'test-user'
    });

    await useCase.execute(event);

    expect(executeMock).not.toHaveBeenCalled();
  });
});
