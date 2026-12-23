import { asClass } from 'awilix';

import { up as createSharingCollections } from '../../../../../../migrations/scripts/20261223120000-create-location-sharing-collections.js';
import { DeleteLocation } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/DeleteLocation.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import { AcceptLocationInvitation } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/AcceptLocationInvitation.js';
import { InviteToLocation } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/InviteToLocation.js';
import { MongoInvitationQuotaRepository } from '../../../../../../src/Contexts/Agro/LocationSharing/infrastructure/persistence/MongoInvitationQuotaRepository.js';
import { MongoInvitedEmailRepository } from '../../../../../../src/Contexts/Agro/LocationSharing/infrastructure/persistence/MongoInvitedEmailRepository.js';
import type { User } from '../../../../../../src/Contexts/Auth/domain/entities/User.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { MongoAuthRepository } from '../../../../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import {
  DomainConcurrentModificationException,
  DomainConflictException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { UserMother } from '../../../../Auth/domain/mothers/UserMother.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';
import { InvitedEmailMother } from '../../domain/mothers/InvitedEmailMother.js';
import { LocationAccessMother } from '../../domain/mothers/LocationAccessMother.js';
import { gardenAccessComponents } from '../../fixtures/gardenAccessComponents.js';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('concurrent changes of who edits a location', () => {
  let context: DbTestContext;
  let owner: User;
  let location: Location;

  const accept = (invitationId: string, guest: User) =>
    context.container
      .createScope()
      .resolve('acceptLocationInvitation')
      .execute(invitationId, guest.id);

  const invite = (email: string) =>
    context.container.createScope().resolve('inviteToLocation').execute(
      { locationId: location.id, email },
      {
        id: owner.id,
        username: owner.username.value,
        email: owner.email.value
      }
    );

  const deleteLocation = () =>
    context.container
      .createScope()
      .resolve('deleteLocation')
      .execute(location.id, owner.id, owner.username.value, [location.version]);

  const storeAccount = async (): Promise<User> => {
    const account = UserMother.active();
    await context.container.resolve('authRepository').create(account);

    return account;
  };

  const storeInvitationOf = async (guest: User): Promise<string> => {
    const sentAt = new Date();
    const entry = InvitedEmailMother.pending(createUserId(guest.id), {
      locationId: location.id,
      ownerId: location.userId,
      email: guest.email.value,
      sentAt,
      expiresAt: new Date(sentAt.getTime() + 7 * DAY_MS)
    });
    await context.container.resolve('invitedEmailRepository').replace(entry);

    return entry.invitation?.id ?? '';
  };

  const editorIds = async (): Promise<string[]> =>
    (
      await context.container
        .resolve('locationAccessRepository')
        .findAllByLocation(location.id)
    ).map(({ editorId }) => editorId);

  const storedEmails = async (): Promise<string[]> =>
    (
      await context.container
        .resolve('invitedEmailRepository')
        .listByLocation(location.id, new Date())
    ).data.map(({ email }) => email);

  const refusalsOf = (results: PromiseSettledResult<unknown>[]): unknown[] =>
    results.flatMap((result) =>
      result.status === 'rejected' ? [result.reason as unknown] : []
    );

  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
      authRepository: asClass(MongoAuthRepository).singleton(),
      invitedEmailRepository: asClass(MongoInvitedEmailRepository).singleton(),
      invitationQuotaRepository: asClass(
        MongoInvitationQuotaRepository
      ).singleton(),
      inviteToLocation: asClass(InviteToLocation).scoped(),
      acceptLocationInvitation: asClass(AcceptLocationInvitation).scoped(),
      deleteLocation: asClass(DeleteLocation).scoped()
    });
    await createSharingCollections(context.db);
  });

  beforeEach(async () => {
    await context.reset();
    owner = await storeAccount();
    location = LocationFactory.domainBase({ userId: createUserId(owner.id) });
    await context.container.resolve('locationRepository').create(location);
  });

  afterAll(async () => {
    await context.close();
  });

  it('creates one access when the same invitation is accepted twice at once', async () => {
    const guest = await storeAccount();
    const invitationId = await storeInvitationOf(guest);

    const refusals = refusalsOf(
      await Promise.allSettled([
        accept(invitationId, guest),
        accept(invitationId, guest)
      ])
    );

    // The loser is refused at once, or told to try again if its unit of work
    // gave up before the winner had finished.
    expect(refusals).toHaveLength(1);
    expect([
      DomainNotFoundException,
      DomainConcurrentModificationException
    ]).toContain((refusals[0] as Error).constructor);
    await expect(accept(invitationId, guest)).rejects.toThrow(
      DomainNotFoundException
    );
    await expect(editorIds()).resolves.toEqual([guest.id]);
  });

  it('gives the tenth place to one of two people who accept at once', async () => {
    const accesses = context.container.resolve('locationAccessRepository');
    for (let editor = 1; editor <= 9; editor += 1) {
      await accesses.create(
        LocationAccessMother.create({
          locationId: location.id,
          ownerId: location.userId
        })
      );
    }
    const guests = [await storeAccount(), await storeAccount()] as const;
    const invitationIds = [
      await storeInvitationOf(guests[0]),
      await storeInvitationOf(guests[1])
    ] as const;

    const refusals = refusalsOf(
      await Promise.allSettled([
        accept(invitationIds[0], guests[0]),
        accept(invitationIds[1], guests[1])
      ])
    );

    expect(refusals).toEqual([expect.any(DomainConflictException)]);
    await expect(editorIds()).resolves.toHaveLength(10);
    await expect(storedEmails()).resolves.toHaveLength(1);
  });

  it('never keeps an entry for a person who is already an editor', async () => {
    const guest = await storeAccount();
    const invitationId = await storeInvitationOf(guest);

    await Promise.allSettled([
      accept(invitationId, guest),
      invite(guest.email.value)
    ]);

    const editors = await editorIds();
    const emails = await storedEmails();
    expect(editors.length + emails.length).toBe(1);
  });

  it.each(['accepts', 'is invited'])(
    'leaves no access and no entry when somebody %s while the location is deleted',
    async (event) => {
      const guest = await storeAccount();
      const invitationId = await storeInvitationOf(guest);

      const [deletion] = await Promise.allSettled([
        deleteLocation(),
        event === 'accepts'
          ? accept(invitationId, guest)
          : invite(guest.email.value)
      ]);

      // A deletion that lost every attempt changed nothing and is repeated.
      if (deletion.status === 'rejected') {
        expect(deletion.reason).toBeInstanceOf(
          DomainConcurrentModificationException
        );
        await deleteLocation();
      }
      await expect(editorIds()).resolves.toEqual([]);
      await expect(storedEmails()).resolves.toEqual([]);
    }
  );
});
