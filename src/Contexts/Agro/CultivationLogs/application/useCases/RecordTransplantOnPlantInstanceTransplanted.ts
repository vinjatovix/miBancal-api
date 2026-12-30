import type { DomainEvent } from '../../../../shared/domain/events/index.js';
import type { PlantInstanceTransplantedPayload } from '../../../PlantInstances/domain/events/PlantInstanceTransplanted.js';
import { randomCultivationLogEntryId } from '../../domain/CultivationLogEntryId.js';
import type { RecordCultivationLogEntry } from './RecordCultivationLogEntry.js';

export type RecordTransplantOnPlantInstanceTransplantedDependencies = {
  recordCultivationLogEntry: RecordCultivationLogEntry;
};

export class RecordTransplantOnPlantInstanceTransplanted {
  private readonly recordCultivationLogEntry: RecordCultivationLogEntry;

  constructor({
    recordCultivationLogEntry
  }: RecordTransplantOnPlantInstanceTransplantedDependencies) {
    this.recordCultivationLogEntry = recordCultivationLogEntry;
  }

  async execute(
    event: DomainEvent<PlantInstanceTransplantedPayload>
  ): Promise<void> {
    if (event.payload.toSeedbed === true) return;

    const {
      plantInstanceId,
      ownerId,
      fromBedId,
      toBedId,
      transplantedAt,
      transplantedBy
    } = event.payload;

    await this.recordCultivationLogEntry.execute({
      id: randomCultivationLogEntryId(),
      userId: ownerId,
      recordedBy: transplantedBy,
      scope: 'instance',
      plantInstanceId,
      type: 'transplant',
      date: transplantedAt,
      details: {
        fromBedId,
        toBedId
      }
    });
  }
}
