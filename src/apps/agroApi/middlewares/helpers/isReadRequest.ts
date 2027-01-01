import type { Request } from 'express';

const READ_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD']);

export const isReadRequest = (req: Request): boolean =>
  READ_METHODS.has(req.method);
