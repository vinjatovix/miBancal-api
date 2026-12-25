import type { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { MongoCultivationLogEntryDocument } from '../../infrastructure/persistence/types/MongoCultivationLogEntryDocument.js';

export interface CultivationLogEntryPersistenceMapper {
  fromMongoDocument(
    document: MongoCultivationLogEntryDocument
  ): CultivationLogEntry;
  toMongoDocument(entry: CultivationLogEntry): MongoCultivationLogEntryDocument;
}
