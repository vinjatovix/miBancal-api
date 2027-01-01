import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { PlantInstance } from '../domain/entities/PlantInstance.js';
import type { PlantInstancePrimitives } from '../domain/entities/types/index.js';
import {
  fromMongoTransplantRecord,
  toMongoTransplantRecord
} from '../infrastructure/persistence/mongoTransplantRecord.js';
import type { MongoPlantInstanceDocument } from '../infrastructure/persistence/types/MongoPlantInstanceDocument.js';
import type { PlantInstancePersistenceMapper } from './interfaces/PlantInstancePersistenceMapper.js';

type SeedSourceDocument = Pick<
  MongoPlantInstanceDocument,
  'sownHere' | 'seedLotId' | 'holeId' | 'germinatedAt'
>;

const entryFromDocument = ({
  boughtSeedling,
  arrival
}: MongoPlantInstanceDocument): Pick<
  PlantInstancePrimitives,
  'boughtSeedling' | 'arrival'
> => ({
  ...(boughtSeedling !== undefined && { boughtSeedling }),
  ...(arrival !== undefined && { arrival })
});

const seedSourceFromDocument = ({
  sownHere,
  seedLotId,
  holeId,
  germinatedAt
}: MongoPlantInstanceDocument): Pick<
  PlantInstancePrimitives,
  'sownHere' | 'seedLotId' | 'holeId' | 'germinatedAt'
> => ({
  ...(sownHere !== undefined && { sownHere }),
  ...(seedLotId !== undefined && { seedLotId: fromMongoId(seedLotId) }),
  ...(holeId !== undefined && { holeId }),
  ...(germinatedAt !== undefined && { germinatedAt })
});

const seedSourceToDocument = ({
  sownHere,
  seedLotId,
  holeId,
  germinatedAt
}: PlantInstance): SeedSourceDocument => ({
  ...(sownHere !== undefined && { sownHere }),
  ...(seedLotId !== undefined && { seedLotId: toMongoId(seedLotId) }),
  ...(holeId !== undefined && { holeId }),
  ...(germinatedAt !== undefined && { germinatedAt: germinatedAt.toString() })
});

export const plantInstancePersistenceMapper: PlantInstancePersistenceMapper = {
  fromMongoDocument(document: MongoPlantInstanceDocument): PlantInstance {
    return PlantInstance.fromPrimitives({
      id: fromMongoId(document._id),
      userId: fromMongoId(document.userId),
      bedId: fromMongoId(document.bedId),
      plantId: fromMongoId(document.plantId),
      ...(document.position !== undefined && {
        position: { x: document.position.x, y: document.position.y }
      }),
      growthStatus: document.growthStatus,
      instanceStatus: document.instanceStatus,
      sownAt: document.sownAt,
      ...entryFromDocument(document),
      ...seedSourceFromDocument(document),
      ...(document.transplantedAt !== undefined && {
        transplantedAt: document.transplantedAt
      }),
      ...(document.transplants !== undefined && {
        transplants: document.transplants.map(fromMongoTransplantRecord)
      }),
      ...(document.removedAt !== undefined && {
        removedAt: document.removedAt
      }),
      ...(document.endReason !== undefined && {
        endReason: document.endReason
      }),
      ...(document.endedAt !== undefined && { endedAt: document.endedAt }),
      ...(document.variety !== undefined && { variety: document.variety }),
      ...(document.notes !== undefined && { notes: document.notes }),
      metadata: document.metadata,
      version: document.version
    });
  },

  toMongoDocument(instance: PlantInstance): MongoPlantInstanceDocument {
    const doc: MongoPlantInstanceDocument = {
      _id: toMongoId(instance.id),
      userId: toMongoId(instance.userId),
      bedId: toMongoId(instance.bedId),
      plantId: toMongoId(instance.plantId),
      growthStatus: instance.growthStatus,
      instanceStatus: instance.instanceStatus,
      sownAt: instance.sownAt.toString(),
      metadata: instance.metadata.toPrimitives(),
      version: instance.version
    };

    if (instance.position !== undefined) {
      doc.position = {
        x: instance.position.x,
        y: instance.position.y
      };
    }

    if (instance.boughtSeedling !== undefined) {
      doc.boughtSeedling = instance.boughtSeedling.toPrimitives();
    }

    if (instance.arrival !== undefined) {
      doc.arrival = instance.arrival.toPrimitives();
    }

    Object.assign(doc, seedSourceToDocument(instance));

    if (instance.transplantedAt !== undefined) {
      doc.transplantedAt = instance.transplantedAt.toString();
      doc.transplants = instance.transplants.map((entry) =>
        toMongoTransplantRecord(entry.toPrimitives())
      );
    }

    if (instance.removedAt !== undefined) {
      doc.removedAt = instance.removedAt.toISOString();
    }

    if (instance.endReason !== undefined) {
      doc.endReason = instance.endReason;
    }

    if (instance.endedAt !== undefined) {
      doc.endedAt = instance.endedAt.toString();
    }

    if (instance.variety !== undefined) {
      doc.variety = instance.variety;
    }

    if (instance.notes !== undefined) {
      doc.notes = instance.notes;
    }

    return doc;
  }
};
