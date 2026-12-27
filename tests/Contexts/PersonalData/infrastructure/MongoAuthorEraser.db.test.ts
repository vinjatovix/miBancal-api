import { asClass } from 'awilix';
import type { Binary, Db } from 'mongodb';

import { up as createAuthorIndexes } from '../../../../migrations/scripts/20261223121000-create-audit-author-indexes.js';
import { up as createSharedWorkIndexes } from '../../../../migrations/scripts/20261227120000-create-shared-work-indexes.js';
import type { BedRepository } from '../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoBedRepository } from '../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import type { ReminderRepository } from '../../../../src/Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import { MongoReminderRepository } from '../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import {
  AUDITED_RECORD_KINDS,
  type AuditedRecordKind,
  ERASED_AUTHOR_MARK
} from '../../../../src/Contexts/PersonalData/domain/index.js';
import {
  MongoAuthorEraser,
  PERSONAL_DATA_INVENTORY
} from '../../../../src/Contexts/PersonalData/infrastructure/index.js';
import {
  DomainConflictException,
  DomainStaleVersionException
} from '../../../../src/Contexts/shared/domain/errors/index.js';
import { Metadata } from '../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { toMongoId } from '../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { BedFactory } from '../../Agro/Beds/domain/mothers/BedFactory.js';
import { ReminderMother } from '../../Agro/Reminders/domain/mothers/ReminderMother.js';
import { random } from '../../shared/fixtures/random.js';

type AuditedDocument = {
  _id: string | Binary;
  metadata: {
    createdAt: Date;
    createdBy: string;
    updatedAt: Date;
    updatedBy: string;
  };
  version: number;
  deletedAt?: Date;
};

const ERASED = 'marta';
const CREATED_AT = new Date('2026-11-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-11-02T10:00:00.000Z');
const VERSION = 3;
const KINDS_WITH_AUDIT_DATA = AUDITED_RECORD_KINDS.filter(
  (kind) => kind !== 'cultivationLogEntries'
);

describe('MongoAuthorEraser', () => {
  let context: DbTestContext;
  let db: Db;
  let eraser: MongoAuthorEraser;

  const collectionOf = (kind: AuditedRecordKind) =>
    db.collection<AuditedDocument>(PERSONAL_DATA_INVENTORY[kind].collection);

  const store = async (
    kind: AuditedRecordKind,
    createdBy: string,
    updatedBy: string,
    state: Pick<AuditedDocument, 'deletedAt'> = {}
  ): Promise<AuditedDocument> => {
    const document = {
      _id: toMongoId(random.uuid()),
      metadata: {
        createdAt: CREATED_AT,
        createdBy,
        updatedAt: UPDATED_AT,
        updatedBy
      },
      version: VERSION,
      ...state
    };
    await collectionOf(kind).insertOne(document);

    return document;
  };

  const stored = (kind: AuditedRecordKind, { _id }: AuditedDocument) =>
    collectionOf(kind).findOne({ _id });

  beforeAll(async () => {
    context = await createDbTestContext({
      bedRepository: asClass(MongoBedRepository).singleton(),
      reminderRepository: asClass(MongoReminderRepository).singleton()
    });
    db = context.db;
    await createAuthorIndexes(db);
    await createSharedWorkIndexes(db);
    eraser = new MongoAuthorEraser({ db });
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  describe.each(KINDS_WITH_AUDIT_DATA)('for %s', (kind) => {
    it.each([
      ['creator', ERASED, 'lucia', ERASED_AUTHOR_MARK, 'lucia'],
      ['last editor', 'lucia', ERASED, 'lucia', ERASED_AUTHOR_MARK],
      ['only author', ERASED, ERASED, ERASED_AUTHOR_MARK, ERASED_AUTHOR_MARK]
    ])(
      'marks the %s, raises the version by one and keeps the dates',
      async (_role, createdBy, updatedBy, markedCreator, markedEditor) => {
        const record = await store(kind, createdBy, updatedBy);

        expect(await eraser.eraseBatch(kind, ERASED, 100)).toBe(1);

        expect(await stored(kind, record)).toEqual({
          ...record,
          metadata: {
            ...record.metadata,
            createdBy: markedCreator,
            updatedBy: markedEditor
          },
          version: VERSION + 1
        });
      }
    );

    it('marks deleted records too', async () => {
      const record = await store(kind, 'lucia', ERASED, {
        deletedAt: UPDATED_AT
      });

      await eraser.eraseBatch(kind, ERASED, 100);

      expect((await stored(kind, record))?.metadata.updatedBy).toBe(
        ERASED_AUTHOR_MARK
      );
    });

    it('leaves alone other people, even if their names start with the same letters', async () => {
      const record = await store(kind, `${ERASED}na`, 'lucia');

      expect(await eraser.eraseBatch(kind, ERASED, 100)).toBe(0);
      expect(await stored(kind, record)).toEqual(record);
    });

    it('marks at most the batch size, and nothing once no record names the person', async () => {
      for (let index = 0; index < 3; index += 1) {
        await store(kind, 'lucia', ERASED);
      }

      expect(await eraser.eraseBatch(kind, ERASED, 2)).toBe(2);
      expect(await eraser.namesAny(ERASED)).toBe(true);
      expect(await eraser.eraseBatch(kind, ERASED, 2)).toBe(1);
      expect(await eraser.namesAny(ERASED)).toBe(false);
      expect(await eraser.eraseBatch(kind, ERASED, 2)).toBe(0);
    });

    it('finds the records without reading the whole collection', async () => {
      await store(kind, ERASED, 'lucia');

      const stages = await planOfTheOnlyFind(
        PERSONAL_DATA_INVENTORY[kind].collection,
        () => eraser.eraseBatch(kind, ERASED, 100)
      );

      expect(stages.map(({ stage }) => stage)).toContain('IXSCAN');
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    });
  });

  describe('for the cultivation log', () => {
    type StoredEntry = {
      _id: string | Binary;
      recordedAt: Date;
      recordedBy?: string;
      version?: number;
    };

    const log = () =>
      db.collection<StoredEntry>(
        PERSONAL_DATA_INVENTORY.cultivationLogEntries.collection
      );

    const storeEntry = async (
      fields: Pick<StoredEntry, 'recordedBy' | 'version'> = {}
    ): Promise<StoredEntry> => {
      const entry = {
        _id: toMongoId(random.uuid()),
        recordedAt: CREATED_AT,
        ...fields
      };
      await log().insertOne(entry);

      return entry;
    };

    const eraseFromLog = (limit = 100): Promise<number> =>
      eraser.eraseBatch('cultivationLogEntries', ERASED, limit);

    it.each([
      ['without a version', {}, 1],
      ['with a version', { version: 1 }, 2]
    ])(
      'marks the author of an entry %s and adds no audit data',
      async (_case, state, version) => {
        const entry = await storeEntry({ recordedBy: ERASED, ...state });

        expect(await eraseFromLog()).toBe(1);

        expect(await log().findOne({ _id: entry._id })).toEqual({
          ...entry,
          recordedBy: ERASED_AUTHOR_MARK,
          version
        });
      }
    );

    it.each([
      ['without an author', {}],
      ['of a person whose name starts the same', { recordedBy: `${ERASED}na` }]
    ])('leaves alone an entry %s', async (_case, fields) => {
      const entry = await storeEntry(fields);

      expect(await eraseFromLog()).toBe(0);
      expect(await log().findOne({ _id: entry._id })).toEqual(entry);
    });

    it('goes on in batches until no entry names the person', async () => {
      for (let index = 0; index < 3; index += 1) {
        await storeEntry({ recordedBy: ERASED });
      }

      expect(await eraseFromLog(2)).toBe(2);
      expect(await eraser.namesAny(ERASED)).toBe(true);
      expect(await eraseFromLog(2)).toBe(1);
      expect(await eraser.namesAny(ERASED)).toBe(false);
    });

    it('finds the entries without reading the whole collection', async () => {
      await storeEntry({ recordedBy: ERASED });

      const stages = await planOfTheOnlyFind(
        PERSONAL_DATA_INVENTORY.cultivationLogEntries.collection,
        () => eraseFromLog()
      );

      expect(stages.map(({ stage }) => stage)).toContain('IXSCAN');
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    });
  });

  it('makes an edit that read the reminder before the replacement change nothing', async () => {
    const reminders =
      context.container.resolve<ReminderRepository>('reminderRepository');
    const reminder = ReminderMother.writtenBy(
      { createdBy: ERASED, updatedBy: ERASED },
      ReminderMother.bedPrimitives()
    );
    await reminders.create(reminder);
    const readBefore = reminder.toPrimitives();

    await eraser.eraseBatch('reminders', ERASED, 100);

    await expect(
      reminders.updateWithDiff(readBefore, {
        ...readBefore,
        notes: 'Written too late'
      })
    ).rejects.toBeInstanceOf(DomainStaleVersionException);
    expect(await eraser.namesAny(ERASED)).toBe(false);
  });

  it('counts a record without a stored version as version 0', async () => {
    const record = await store('beds', ERASED, 'lucia');
    await collectionOf('beds').updateOne(
      { _id: record._id },
      { $unset: { version: '' } }
    );

    await eraser.eraseBatch('beds', ERASED, 100);

    expect((await stored('beds', record))?.version).toBe(1);
  });

  it('takes a username that starts with a dollar sign as text', async () => {
    const username = '$metadata.updatedBy';
    const own = await store('beds', username, 'lucia');

    expect(await eraser.eraseBatch('beds', username, 100)).toBe(1);

    expect((await stored('beds', own))?.metadata).toMatchObject({
      createdBy: ERASED_AUTHOR_MARK,
      updatedBy: 'lucia'
    });
  });

  it('makes an edit that read the bed before the replacement fail instead of writing the name back', async () => {
    const beds = context.container.resolve<BedRepository>('bedRepository');
    const bed = BedFactory.create({ metadata: Metadata.create(ERASED) });
    await beds.save(bed);
    const readBefore = await beds.findActiveOfAnyOwnerById(bed.id);
    if (readBefore === null) throw new TypeError('No bed was stored');

    await eraser.eraseBatch('beds', ERASED, 100);

    await expect(beds.updateCanvasStates([readBefore])).rejects.toBeInstanceOf(
      DomainConflictException
    );
    expect(await eraser.namesAny(ERASED)).toBe(false);
  });
});
