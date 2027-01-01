import type { Express } from 'express';

import { createDocumentationRouter } from './documentationRouter.js';
import { loadOpenApiSpec } from './loadOpenApiSpec.js';

export function setupSwagger(app: Express): void {
  const spec = loadOpenApiSpec();

  app.use('/docs', createDocumentationRouter(spec));
}
