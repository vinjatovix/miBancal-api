import {
  Router,
  type NextFunction,
  type Request,
  type Response
} from 'express';
import swaggerUi, { type JsonObject } from 'swagger-ui-express';

import { isReadRequest } from '../middlewares/helpers/index.js';

const DOCUMENTATION_PATHS: ReadonlySet<string> = new Set([
  '/',
  '/swagger-ui.css',
  '/swagger-ui.css.map',
  '/swagger-ui-bundle.js',
  '/swagger-ui-standalone-preset.js',
  '/swagger-ui-init.js',
  '/favicon-32x32.png',
  '/favicon-16x16.png'
]);

// The package answers any path under its mount with the page, and serves every
// file of its folder.
const leaveUnlessDocumentation = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (isReadRequest(req) && DOCUMENTATION_PATHS.has(req.path)) {
    next();
    return;
  }

  next('router');
};

export const createDocumentationRouter = (spec: JsonObject): Router => {
  const router = Router();
  router.use(leaveUnlessDocumentation);
  router.use(swaggerUi.serve, swaggerUi.setup(spec));

  return router;
};
