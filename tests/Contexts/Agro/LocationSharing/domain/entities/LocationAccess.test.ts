import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { LocationAccessMother } from '../mothers/LocationAccessMother.js';

describe('LocationAccess', () => {
  it('makes the invited person an editor from the moment of the acceptance', () => {
    const since = new Date('2026-12-24T08:00:00.000Z');

    const access = LocationAccessMother.create({ since });

    expect(access.permission).toBe('editor');
    expect(access.since).toEqual(since);
  });

  it('refuses the owner as editor of their own location', () => {
    const ownerId = randomUserId();

    expect(() =>
      LocationAccessMother.create({ ownerId, editorId: ownerId })
    ).toThrow(InvalidArgumentException);
  });
});
