import { z } from 'zod';

import { dateResponseSchema } from '../../shared/responseSchemas.js';

export const invitedEmailResponseSchema = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  sentAt: dateResponseSchema,
  expiresAt: dateResponseSchema
});

export const receivedInvitationResponseSchema = z.strictObject({
  id: z.uuid(),
  locationName: z.string(),
  invitedBy: z.string(),
  sentAt: dateResponseSchema,
  expiresAt: dateResponseSchema
});

export const locationEditorResponseSchema = z.strictObject({
  id: z.uuid(),
  username: z.string(),
  since: dateResponseSchema
});
