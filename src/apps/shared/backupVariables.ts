import type { S3CopyStorageOptions } from '../../Contexts/Backups/infrastructure/index.js';
import { createError } from '../../shared/errors/index.js';

export const invalidVariable = (variable: string, rule: string): Error =>
  createError.internal(`${variable} ${rule}`);

export const requiredVariable = (variable: string): string => {
  const value = process.env[variable]?.trim();
  if (!value) throw invalidVariable(variable, 'is required');

  return value;
};

const storageEndpoint = (): string => {
  const variable = 'BACKUP_S3_ENDPOINT';
  const value = requiredVariable(variable);
  if (!URL.canParse(value) || new URL(value).protocol !== 'https:') {
    throw invalidVariable(variable, 'must be an https URL');
  }

  return value;
};

export const copyStorageOptions = (): S3CopyStorageOptions => ({
  endpoint: storageEndpoint(),
  bucket: requiredVariable('BACKUP_S3_BUCKET'),
  accessKeyId: requiredVariable('BACKUP_S3_ACCESS_KEY_ID'),
  secretAccessKey: requiredVariable('BACKUP_S3_SECRET_ACCESS_KEY')
});
