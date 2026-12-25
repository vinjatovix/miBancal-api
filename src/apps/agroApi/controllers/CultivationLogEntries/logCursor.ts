import { z } from 'zod';

import type {
  CultivationLogDirection,
  CultivationLogPosition
} from '../../../../Contexts/Agro/CultivationLogs/domain/entities/types/index.js';

export type LogCursor = CultivationLogPosition & {
  direction: CultivationLogDirection;
};

const MAX_CURSOR_LENGTH = 512;
const MALFORMED_CURSOR = 'Expected the nextCursor of a previous page';

const cursorElements = z.tuple([
  z.iso.date(),
  z.iso.datetime(),
  z.uuid(),
  z.enum(['asc', 'desc'])
]);

// `Buffer` skips what it cannot decode, so only a text that encodes back to
// itself is one the server could have sent.
const decoded = (text: string): unknown => {
  const bytes = Buffer.from(text, 'base64url');
  if (bytes.toString('base64url') !== text) return undefined;

  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch {
    return undefined;
  }
};

export const logCursorSchema = z
  .string()
  .max(MAX_CURSOR_LENGTH)
  .regex(/^[\w-]+$/, { message: MALFORMED_CURSOR })
  .transform((text, context): LogCursor => {
    const elements = cursorElements.safeParse(decoded(text));

    if (!elements.success) {
      context.addIssue({ code: 'custom', message: MALFORMED_CURSOR });
      return z.NEVER;
    }

    const [date, recordedAt, id, direction] = elements.data;
    return { date, recordedAt: new Date(recordedAt), id, direction };
  });

export const encodeLogCursor = ({
  date,
  recordedAt,
  id,
  direction
}: LogCursor): string =>
  Buffer.from(
    JSON.stringify([date, recordedAt.toISOString(), id, direction])
  ).toString('base64url');
