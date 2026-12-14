import { maskArguments } from '../../../Contexts/shared/plugins/masking/maskValue.js';

export const reportRouteLoadFailure = (file: string, err: unknown): never => {
  console.error(`Failed to load route file ${file}:`, ...maskArguments([err]));
  throw err;
};
