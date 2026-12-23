import { asClass } from 'awilix';

import { up as createSharingCollections } from '../../../../../../migrations/scripts/20261223120000-create-location-sharing-collections.js';
import { randomLocationId } from '../../../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import type { InvitedEmail } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/entities/InvitedEmail.js';
import { createInvitedEmailId } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/InvitedEmailId.js';
import { MongoInvitedEmailRepository } from '../../../../../../src/Contexts/Agro/LocationSharing/infrastructure/persistence/MongoInvitedEmailRepository.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { InvitedEmailMother } from '../../domain/mothers/InvitedEmailMother.js';

const COLLECTION = 'location_invited_emails';
const { EXPIRES_AT } = InvitedEmailMother;
const BEFORE_EXPIRY = new Date(EXPIRES_AT.getTime() - 1);
const FIRST_ID = createInvitedEmailId('018f0000-0000-7000-8000-000000000001');
const SECOND_ID = createInvitedEmailId('018f0000-0000-7000-8000-000000000002');

const idsOf = (entries: readonly InvitedEmail[]): string[] =>
  entries.map(({ id }) => id);

describe('MongoInvitedEmailRepository', () => {
  let context: DbTestContext;
  let repository: MongoInvitedEmailRepository;

  const store = async (...entries: InvitedEmail[]): Promise<void> => {
    for (const entry of entries) await repository.replace(entry);
  };

  const findStored = ({ locationId, email }: InvitedEmail) =>
    repository.findStoredByLocationAndEmail(locationId, email);

  beforeAll(async () => {
    context = await createDbTestContext({
      invitedEmailRepository: asClass(MongoInvitedEmailRepository).singleton()
    });
    await createSharingCollections(context.db);
    repository = context.container.resolve('invitedEmailRepository');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it.each([
    ['with an invitation', InvitedEmailMother.pending()],
    ['without an invitation', InvitedEmailMother.withoutInvitation()]
  ])('reads back an entry %s', async (_case, entry) => {
    await store(entry);

    expect(await findStored(entry)).toEqual(entry);
  });

  it('omits the missing invitation instead of storing a null', async () => {
    const entry = InvitedEmailMother.pending();
    await store(
      entry,
      InvitedEmailMother.withoutInvitation({
        id: entry.id,
        locationId: entry.locationId,
        email: entry.email
      })
    );

    const documents = await context.db.collection(COLLECTION).find().toArray();

    expect(documents).toHaveLength(1);
    expect(documents[0]).not.toHaveProperty('invitation');
  });

  it('refuses a second entry of one email in one location', async () => {
    const entry = InvitedEmailMother.withoutInvitation();
    await store(entry);

    await expect(
      store(
        InvitedEmailMother.withoutInvitation({
          locationId: entry.locationId,
          email: entry.email
        })
      )
    ).rejects.toThrow(DomainConflictException);
  });

  it('answers an expired entry only to the read that keeps its id', async () => {
    const entry = InvitedEmailMother.pending();
    const { id, accountId } = entry.invitation!;
    await store(entry);

    expect(await findStored(entry)).toEqual(entry);
    expect(await repository.findByInvitationId(id, BEFORE_EXPIRY)).toEqual(
      entry
    );
    expect(await repository.findByInvitationId(id, EXPIRES_AT)).toBeNull();
    expect(
      (await repository.listByLocation(entry.locationId, EXPIRES_AT)).data
    ).toEqual([]);
    expect(
      (await repository.listPendingByAccount(accountId, EXPIRES_AT)).data
    ).toEqual([]);
  });

  it('lists the entries of a location newest first, the id breaking ties, in pages', async () => {
    const locationId = randomLocationId();
    const oldest = InvitedEmailMother.withoutInvitation({
      locationId,
      sentAt: new Date('2026-12-20T00:00:00.000Z')
    });
    const second = InvitedEmailMother.declined(undefined, {
      id: SECOND_ID,
      locationId
    });
    const first = InvitedEmailMother.pending(undefined, {
      id: FIRST_ID,
      locationId
    });
    await store(oldest, second, first, InvitedEmailMother.withoutInvitation());

    const page = await repository.listByLocation(locationId, BEFORE_EXPIRY, {
      page: 1,
      limit: 2
    });
    const rest = await repository.listByLocation(locationId, BEFORE_EXPIRY, {
      page: 2,
      limit: 2
    });

    expect(idsOf(page.data)).toEqual([FIRST_ID, SECOND_ID]);
    expect(idsOf(rest.data)).toEqual([oldest.id]);
    expect(page.pagination).toMatchObject({ totalItems: 3, totalPages: 2 });
  });

  it('lists only the pending invitations of the account', async () => {
    const accountId = randomUserId();
    const pending = InvitedEmailMother.pending(accountId);
    await store(
      pending,
      InvitedEmailMother.declined(accountId),
      InvitedEmailMother.pending()
    );

    const { data } = await repository.listPendingByAccount(
      accountId,
      BEFORE_EXPIRY
    );

    expect(idsOf(data)).toEqual([pending.id]);
  });

  it('reads the unexpired entries of an owner oldest first, without telling which emails have an account', async () => {
    const ownerId = randomUserId();
    const older = InvitedEmailMother.withoutInvitation({
      ownerId,
      sentAt: new Date('2026-12-20T00:00:00.000Z')
    });
    const newer = InvitedEmailMother.declined(undefined, { ownerId });
    await store(newer, older, InvitedEmailMother.pending());

    const entries = await repository.findAllByOwner(ownerId, BEFORE_EXPIRY);

    expect(idsOf(entries)).toEqual([older.id, newer.id]);
    expect(entries.map(({ invitation }) => invitation)).toEqual([
      undefined,
      undefined
    ]);
    expect(await repository.findAllByOwner(ownerId, EXPIRES_AT)).toEqual([]);
  });

  it('reads the unexpired invitations of an account oldest first, declined ones included', async () => {
    const accountId = randomUserId();
    const older = InvitedEmailMother.declined(accountId, {
      sentAt: new Date('2026-12-20T00:00:00.000Z')
    });
    const newer = InvitedEmailMother.pending(accountId);
    await store(newer, older, InvitedEmailMother.pending());

    expect(await repository.findAllByAccount(accountId, BEFORE_EXPIRY)).toEqual(
      [older, newer]
    );
    expect(await repository.findAllByAccount(accountId, EXPIRES_AT)).toEqual(
      []
    );
  });

  it('stores a decline once and only before the expiry', async () => {
    const accountId = randomUserId();
    const entry = InvitedEmailMother.pending(accountId);
    const declined = entry.decline(accountId, BEFORE_EXPIRY);
    await store(entry);

    expect(await repository.storeDecline(declined, EXPIRES_AT)).toBe(false);
    expect(await repository.storeDecline(declined, BEFORE_EXPIRY)).toBe(true);
    expect(await repository.storeDecline(declined, BEFORE_EXPIRY)).toBe(false);
    expect(await findStored(entry)).toEqual(declined);
  });

  it('does not store the decline of an invitation that a new one replaced', async () => {
    const accountId = randomUserId();
    const entry = InvitedEmailMother.pending(accountId);
    const { id, locationId, ownerId, email } = entry;
    const renewed = InvitedEmailMother.pending(accountId, {
      id,
      locationId,
      ownerId,
      email
    });
    await store(entry, renewed);

    expect(
      await repository.storeDecline(
        entry.decline(accountId, BEFORE_EXPIRY),
        BEFORE_EXPIRY
      )
    ).toBe(false);
    expect(await findStored(entry)).toEqual(renewed);
  });

  it('deletes an unexpired entry only in its own location', async () => {
    const entry = InvitedEmailMother.pending();
    await store(entry);
    const deleteIn = (locationId: string, at: Date): Promise<boolean> =>
      repository.deleteByIdAndLocation(entry.id, locationId, at);

    expect(await deleteIn(randomLocationId(), BEFORE_EXPIRY)).toBe(false);
    expect(await deleteIn(entry.locationId, EXPIRES_AT)).toBe(false);
    expect(await deleteIn(entry.locationId, BEFORE_EXPIRY)).toBe(true);
    expect(await findStored(entry)).toBeNull();
  });

  it('deletes every entry of a location and keeps the others', async () => {
    const locationId = randomLocationId();
    const kept = InvitedEmailMother.pending();
    await store(
      kept,
      InvitedEmailMother.pending(undefined, { locationId }),
      InvitedEmailMother.withoutInvitation({ locationId })
    );

    expect(await repository.deleteAllByLocation(locationId)).toBe(2);
    expect(await findStored(kept)).toEqual(kept);
  });

  it('takes part in the active unit of work', async () => {
    const entry = InvitedEmailMother.pending();
    const failure = new DomainConflictException('the unit fails');

    await expect(
      context.container.resolve('unitOfWork').run(async () => {
        await store(entry);
        expect(await findStored(entry)).toEqual(entry);
        throw failure;
      })
    ).rejects.toThrow(failure);

    expect(await findStored(entry)).toBeNull();
  });

  it.each<[string, (entry: InvitedEmail) => Promise<unknown>]>([
    [
      'one entry',
      ({ id, locationId }) =>
        repository.deleteByIdAndLocation(id, locationId, BEFORE_EXPIRY)
    ],
    [
      'the entries of a location',
      ({ locationId }) => repository.deleteAllByLocation(locationId)
    ]
  ])(
    'undoes the deletion of %s when its unit of work fails',
    async (_what, remove) => {
      const entry = InvitedEmailMother.pending();
      const failure = new DomainConflictException('the unit fails');
      await store(entry);

      await expect(
        context.container.resolve('unitOfWork').run(async () => {
          await remove(entry);
          throw failure;
        })
      ).rejects.toThrow(failure);

      expect(await findStored(entry)).toEqual(entry);
    }
  );

  it.each<[string, () => Promise<unknown>]>([
    [
      'the entries of a location',
      () => repository.listByLocation(randomLocationId(), BEFORE_EXPIRY)
    ],
    [
      'the invitations of an account',
      () => repository.listPendingByAccount(randomUserId(), BEFORE_EXPIRY)
    ],
    [
      'every entry of an owner',
      () => repository.findAllByOwner(randomUserId(), BEFORE_EXPIRY)
    ],
    [
      'every invitation of an account',
      () => repository.findAllByAccount(randomUserId(), BEFORE_EXPIRY)
    ]
  ])('reads %s through an index', async (_case, read) => {
    const stages = await planOfTheOnlyFind(COLLECTION, read);

    expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
  });
});
