import { z } from 'zod';

import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import { listQuerySchema } from '../../shared/listQuerySchema.js';
import { emptyBody, emptyQuery } from '../../shared/requestSchemas.js';

const locationParams = z.object({ id: z.uuid() });

const invitationParams = z.object({ id: z.uuid() });

const pageQuery = listQuerySchema({ filter: {}, sortableKeys: [] });

// Refused email domains are left to the domain: such a request is well formed
// and counts for the limit of invitation requests.
const inviteToLocationBody = z.object({
  email: z.email().min(6).max(255)
});

export const inviteToLocationRequest = {
  params: locationParams,
  query: emptyQuery,
  body: inviteToLocationBody
} satisfies RequestSchemas;

export const listInvitedEmailsRequest = {
  params: locationParams,
  query: pageQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const listReceivedInvitationsRequest = {
  query: pageQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const answerInvitationRequest = {
  params: invitationParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const withdrawInvitedEmailRequest = {
  params: locationParams.extend({ invitedEmailId: z.uuid() }),
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const listLocationEditorsRequest = {
  params: locationParams,
  query: pageQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const revokeLocationEditorRequest = {
  params: locationParams.extend({ editorId: z.uuid() }),
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const leaveLocationRequest = {
  params: locationParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;
