import { SessionTokenSigner } from '../../../../../src/Contexts/Auth/application/services/index.js';
import { DomainUnauthorizedException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { EncrypterAdapterMock } from '../../__mocks__/index.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import { UserSessionMother } from '../../domain/mothers/UserSessionMother.js';

describe('SessionTokenSigner', () => {
  it('names the session, the stored identity and roles, and expires with the session', async () => {
    const encrypter = new EncrypterAdapterMock();
    encrypter.setSignedToken('the-token');
    const user = UserMother.active();
    const session = UserSessionMother.of(user);

    const token = await new SessionTokenSigner({ encrypter }).sign(
      user,
      session
    );

    expect(token).toBe('the-token');
    expect(encrypter.onlySigned()).toEqual({
      claims: {
        sid: session.id,
        id: user.id,
        email: user.email.value,
        username: user.username.value,
        roles: user.roles.toPrimitives()
      },
      expiresAt: session.expiresAt
    });
  });

  it('refuses when the token cannot be signed', async () => {
    const encrypter = new EncrypterAdapterMock();
    encrypter.setSignedToken(null);
    const user = UserMother.active();

    await expect(
      new SessionTokenSigner({ encrypter }).sign(
        user,
        UserSessionMother.of(user)
      )
    ).rejects.toThrow(DomainUnauthorizedException);
  });
});
