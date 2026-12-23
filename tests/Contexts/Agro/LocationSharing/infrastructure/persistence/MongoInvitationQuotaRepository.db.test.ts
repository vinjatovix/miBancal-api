import { asClass } from 'awilix';

import { up as createSharingCollections } from '../../../../../../migrations/scripts/20261223120000-create-location-sharing-collections.js';
import { MongoInvitationQuotaRepository } from '../../../../../../src/Contexts/Agro/LocationSharing/infrastructure/persistence/MongoInvitationQuotaRepository.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';

const HOUR_MS = 60 * 60 * 1000;
const NOW = new Date('2026-12-23T10:00:00.000Z');

const hoursAfter = (hours: number): Date =>
  new Date(NOW.getTime() + hours * HOUR_MS);

class ForcedFailure extends Error {}

describe('MongoInvitationQuotaRepository', () => {
  let context: DbTestContext;
  let repository: MongoInvitationQuotaRepository;

  const stored = () =>
    context.db
      .collection('location_invitation_quotas')
      .find()
      .project<{ requestedAt: Date[]; expiresAt: Date }>({ _id: 0 })
      .toArray();

  const admitTimes = async (
    accountId: string,
    times: number,
    at = NOW
  ): Promise<void> => {
    for (let request = 1; request <= times; request += 1) {
      await expect(repository.admitRequest(accountId, at)).resolves.toBe(true);
    }
  };

  beforeAll(async () => {
    context = await createDbTestContext({
      invitationQuotaRepository: asClass(
        MongoInvitationQuotaRepository
      ).singleton()
    });
    await createSharingCollections(context.db);
    repository = context.container.resolve('invitationQuotaRepository');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('admits 10 requests and refuses the next one without writing', async () => {
    const accountId = randomUserId();
    await admitTimes(accountId, 10);
    const before = await stored();

    await expect(
      repository.admitRequest(accountId, hoursAfter(1))
    ).resolves.toBe(false);

    expect(await stored()).toEqual(before);
    expect(before[0]?.requestedAt).toHaveLength(10);
  });

  it('counts each account on its own', async () => {
    await admitTimes(randomUserId(), 10);

    await admitTimes(randomUserId(), 1);
  });

  it('keeps the last requests newest first and expires a day after the last', async () => {
    const accountId = randomUserId();
    await admitTimes(accountId, 1, hoursAfter(2));
    await admitTimes(accountId, 1, hoursAfter(1));

    expect(await stored()).toEqual([
      {
        requestedAt: [hoursAfter(2), hoursAfter(1)],
        expiresAt: hoursAfter(26)
      }
    ]);
  });

  it('admits a request again exactly 24 hours after the tenth most recent', async () => {
    const accountId = randomUserId();
    await admitTimes(accountId, 1);
    await admitTimes(accountId, 9, hoursAfter(1));

    await expect(
      repository.admitRequest(accountId, new Date(hoursAfter(24).getTime() - 1))
    ).resolves.toBe(false);
    await admitTimes(accountId, 1, hoursAfter(24));

    const [quota] = await stored();
    expect(quota?.requestedAt).toHaveLength(10);
  });

  it('admits exactly 10 of 12 parallel requests of a new account', async () => {
    const accountId = randomUserId();

    const answers = await Promise.all(
      Array.from({ length: 12 }, () => repository.admitRequest(accountId, NOW))
    );

    expect(answers.filter(Boolean)).toHaveLength(10);
  });

  it('keeps the count when the active unit of work fails', async () => {
    const unitOfWork = context.container.resolve('unitOfWork');

    await expect(
      unitOfWork.run(async () => {
        await repository.admitRequest(randomUserId(), NOW);
        throw new ForcedFailure();
      })
    ).rejects.toThrow(ForcedFailure);

    expect(await stored()).toHaveLength(1);
  });
});
