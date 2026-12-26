import { SignOut } from '../../../../../src/Contexts/Auth/application/index.js';
import { InvalidSessionException } from '../../../../../src/Contexts/Auth/domain/errors/index.js';
import { UserSessionRepositoryMock } from '../../__mocks__/index.js';
import { UserSessionMother } from '../../domain/mothers/UserSessionMother.js';
import { recordedLogger } from '../__fixtures__/recordedLogger.js';

const NOW = new Date('2026-12-25T10:00:00.000Z');

describe('SignOut', () => {
  let sessions: UserSessionRepositoryMock;
  let signOut: SignOut;

  beforeEach(() => {
    recordedLogger.info.mockClear();
    sessions = new UserSessionRepositoryMock();
    signOut = new SignOut({
      userSessionRepository: sessions,
      sessionClock: () => NOW,
      logger: recordedLogger
    });
  });

  it('should close the session that sends the request and no other', async () => {
    const session = UserSessionMother.create();
    const other = UserSessionMother.create({ userId: session.userId });
    sessions.hold(session).hold(other);

    await signOut.execute({ userId: session.userId, sessionId: session.id });

    expect(sessions.sessions()).toEqual([
      { ...session.toPrimitives(), closedAt: NOW },
      other.toPrimitives()
    ]);
    expect(recordedLogger.info.mock.calls).toEqual([
      ['Signed out', { userId: session.userId }]
    ]);
  });

  it.each([
    ['already closed', UserSessionMother.closed(), true],
    ['not stored', UserSessionMother.create(), false]
  ])(
    'should refuse a session that is %s and log nothing',
    async (_case, session, isStored) => {
      if (isStored) sessions.hold(session);

      await expect(
        signOut.execute({ userId: session.userId, sessionId: session.id })
      ).rejects.toThrow(InvalidSessionException);

      expect(recordedLogger.info).not.toHaveBeenCalled();
    }
  );
});
