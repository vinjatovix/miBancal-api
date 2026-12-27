import type { LocationPermission } from '../../../Contexts/Agro/LocationSharing/domain/entities/LocationAccess.js';

type PermissionOperators = {
  eq?: LocationPermission;
  in?: LocationPermission[];
};

type PermissionChoice<TFilter> = {
  filter?: Omit<TFilter, 'permission'>;
  permissions?: readonly LocationPermission[];
};

/**
 * `permission` depends on who reads, so no record stores it: it goes to the
 * access rule and never to a query.
 */
export const splitPermission = <
  TFilter extends { permission?: PermissionOperators }
>(
  filter: TFilter | undefined
): PermissionChoice<TFilter> => {
  if (filter === undefined) return {};
  const { permission, ...stored } = filter;
  const permissions =
    permission?.eq === undefined ? permission?.in : [permission.eq];

  return {
    ...(Object.keys(stored).length > 0 && { filter: stored }),
    ...(permissions !== undefined && { permissions })
  };
};
