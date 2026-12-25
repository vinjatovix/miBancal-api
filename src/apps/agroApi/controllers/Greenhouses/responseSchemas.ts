import { z } from 'zod';

import { dateResponseSchema } from '../../shared/responseSchemas.js';

export const greenhouseResponseSchema = z.strictObject({
  id: z.uuid(),
  locationId: z.uuid(),
  name: z.string().min(1).max(100),
  width: z.number().positive(),
  height: z.number().positive(),
  shape: z.strictObject({ kind: z.literal('rectangle') }),
  position: z.strictObject({ x: z.number(), y: z.number() }).nullable(),
  rotation: z.number().int().min(0).max(359),
  createdAt: dateResponseSchema,
  updatedAt: dateResponseSchema,
  version: z.number().int().min(0)
});

export type GreenhouseResponse = z.input<typeof greenhouseResponseSchema>;
