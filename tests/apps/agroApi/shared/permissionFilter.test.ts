import { splitPermission } from '../../../../src/apps/agroApi/shared/permissionFilter.js';

type Filter = NonNullable<Parameters<typeof splitPermission>[0]> & {
  bedId?: { eq: string };
};

describe('splitPermission', () => {
  it.each([
    ['one kind', { eq: 'editor' as const }, ['editor']],
    [
      'a list',
      { in: ['owner' as const, 'editor' as const] },
      ['owner', 'editor']
    ]
  ])('takes %s out of the filter', (_label, permission, permissions) => {
    const filter = { bedId: { eq: 'bed' } };

    expect(splitPermission({ ...filter, permission })).toStrictEqual({
      filter,
      permissions
    });
  });

  it('leaves no filter when permission was the only field', () => {
    expect(splitPermission({ permission: { eq: 'owner' } })).toStrictEqual({
      permissions: ['owner']
    });
  });

  it('asks for no kind when none was chosen', () => {
    const filter: Filter = { bedId: { eq: 'bed' } };

    expect(splitPermission(filter)).toStrictEqual({ filter });
    expect(splitPermission(undefined)).toStrictEqual({});
  });
});
