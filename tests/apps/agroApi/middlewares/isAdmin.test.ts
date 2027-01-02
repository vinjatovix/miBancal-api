import type { Request, Response, NextFunction } from 'express';
import type { AppContainer } from '../../../../src/apps/agroApi/container.js';
import { EnsureAuthentication } from '../../../../src/apps/agroApi/middlewares/EnsureAuthentication.js';
import { isAdmin } from '../../../../src/apps/agroApi/middlewares/isAdmin.js';

describe('isAdmin middleware', () => {
  it('should delegate to EnsureAuthentication.isAdministrator', () => {
    const next = vi.fn() as NextFunction;
    const res = {} as Response;

    const isAdminSpy = vi
      .spyOn(EnsureAuthentication, 'isAdministrator')
      .mockImplementation(() => undefined);

    const req = {
      container: {
        resolve: vi.fn().mockReturnValue('logger')
      }
    } as unknown as Request & { container: AppContainer };

    isAdmin(req, res, next);

    expect(isAdminSpy).toHaveBeenCalledWith(
      { logger: 'logger' },
      req,
      res,
      next
    );

    isAdminSpy.mockRestore();
  });
});
