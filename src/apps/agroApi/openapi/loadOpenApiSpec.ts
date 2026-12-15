import fs from 'node:fs';
import path from 'node:path';
import { load } from 'js-yaml';
import { createError } from '../../../shared/errors/index.js';

export function loadOpenApiSpec(): Record<string, unknown> {
  const filePath = path.resolve(
    path.dirname(new URL(import.meta.url).pathname),
    'openapi.yaml'
  );

  const file = fs.readFileSync(filePath, 'utf8');

  const doc = load(file);

  if (!doc || typeof doc !== 'object') {
    throw createError.internal('Invalid OpenAPI spec');
  }

  return doc as Record<string, unknown>;
}
