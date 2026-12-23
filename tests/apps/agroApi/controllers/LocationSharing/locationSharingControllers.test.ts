import type { NextFunction, Request } from 'express';

import {
  AcceptLocationInvitationController,
  DeclineLocationInvitationController,
  InviteToLocationController,
  LeaveLocationController,
  ListInvitedEmailsController,
  ListLocationEditorsController,
  ListReceivedInvitationsController,
  RevokeLocationEditorController,
  WithdrawInvitedEmailController
} from '../../../../../src/apps/agroApi/controllers/LocationSharing/index.js';
import {
  answerInvitationRequest,
  inviteToLocationRequest,
  leaveLocationRequest,
  listInvitedEmailsRequest,
  listLocationEditorsRequest,
  listReceivedInvitationsRequest,
  revokeLocationEditorRequest,
  withdrawInvitedEmailRequest
} from '../../../../../src/apps/agroApi/controllers/LocationSharing/requestSchemas.js';
import type { RequestSchemas } from '../../../../../src/apps/agroApi/middlewares/validateRequest.js';
import type { HttpController } from '../../../../../src/apps/agroApi/shared/HttpController.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  buildNext,
  buildRequest,
  buildResponse,
  expectInternalErrorPassedTo,
  runWithValidation
} from '../../shared/fixtures/httpFakes.js';

const ID = '0192e200-0000-7000-8000-000000000001';
const USER = {
  id: '0192e200-0000-7000-8000-000000000002',
  username: 'grower',
  email: 'grower@example.com',
  roles: ['user']
};
const SENT_AT = new Date('2026-12-23T10:00:00.000Z');
const EXPIRES_AT = new Date('2026-12-30T10:00:00.000Z');
const PAGINATION = { page: 1, limit: 25, totalPages: 1, totalItems: 1 };

describe('location sharing controllers', () => {
  const execute = jest.fn();
  const logger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };
  const useCase = { execute } as never;

  const run = async (
    controller: HttpController,
    schemas: RequestSchemas,
    req: Request
  ) => {
    const response = buildResponse({ user: USER });
    const next = buildNext();
    const refusal = await runWithValidation(schemas, req, response.res);
    if (refusal === undefined) {
      await controller.run(req, response.res, next as NextFunction);
    }

    return { ...response, next, refusal };
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe('inviting', () => {
    const invite = (body: unknown) =>
      run(
        new InviteToLocationController({ inviteToLocation: useCase }),
        inviteToLocationRequest,
        buildRequest({ params: { id: ID }, body })
      );

    it('answers 202 with the entry and the fixed notice', async () => {
      const entry = {
        id: ID,
        email: 'guest@example.com',
        sentAt: SENT_AT,
        expiresAt: EXPIRES_AT
      };
      execute.mockResolvedValue(entry);

      const { status, json } = await invite({ email: entry.email });

      expect(execute).toHaveBeenCalledWith(
        { locationId: ID, email: entry.email },
        USER
      );
      expect(status).toHaveBeenCalledWith(202);
      expect(json).toHaveBeenCalledWith({
        ...entry,
        notice:
          'The invitation only arrives if this email has an active account.'
      });
    });

    it.each([
      ['no email', {}],
      ['something that is not an email', { email: 'guest' }],
      ['an email that is too long', { email: `${'a'.repeat(250)}@a.com` }],
      ['an unknown field', { email: 'guest@example.com', role: 'owner' }]
    ])('refuses a body with %s', async (_case, body) => {
      const { refusal } = await invite(body);

      expect(refusal).toMatchObject({ statusCode: 400 });
      expect(execute).not.toHaveBeenCalled();
    });

    it('leaves a refused email domain to the use case', async () => {
      await invite({ email: 'guest@mailinator.com' });

      expect(execute).toHaveBeenCalledTimes(1);
    });
  });

  describe.each([
    {
      name: 'the invited emails of a location',
      controller: () =>
        new ListInvitedEmailsController({
          listInvitedEmails: useCase,
          logger
        }),
      schemas: listInvitedEmailsRequest,
      params: { id: ID },
      args: [ID, USER.id],
      item: {
        id: ID,
        email: 'guest@example.com',
        sentAt: SENT_AT,
        expiresAt: EXPIRES_AT
      }
    },
    {
      name: 'the editors of a location',
      controller: () =>
        new ListLocationEditorsController({
          listLocationEditors: useCase,
          logger
        }),
      schemas: listLocationEditorsRequest,
      params: { id: ID },
      args: [ID, USER.id],
      item: { id: ID, username: 'marta', since: SENT_AT }
    },
    {
      name: 'the received invitations',
      controller: () =>
        new ListReceivedInvitationsController({
          listReceivedInvitations: useCase,
          logger
        }),
      schemas: listReceivedInvitationsRequest,
      params: {},
      args: [USER.id],
      item: {
        id: ID,
        locationName: 'Huerta',
        invitedBy: 'lucia',
        sentAt: SENT_AT,
        expiresAt: EXPIRES_AT
      }
    }
  ])('listing $name', ({ controller, schemas, params, args, item }) => {
    it('answers 200 with the requested page', async () => {
      const page = { data: [item], pagination: PAGINATION };
      execute.mockResolvedValue(page);

      const { status, json } = await run(
        controller(),
        schemas,
        buildRequest({
          params,
          query: { pagination: { page: '2', limit: '5' } }
        })
      );

      expect(execute).toHaveBeenCalledWith(...args, { page: 2, limit: 5 });
      expect(status).toHaveBeenCalledWith(200);
      expect(json).toHaveBeenCalledWith(page);
    });

    it('never sends an item that says more than the contract', async () => {
      execute.mockResolvedValue({
        data: [{ ...item, status: 'declined' }],
        pagination: PAGINATION
      });

      const { json, next } = await run(
        controller(),
        schemas,
        buildRequest({ params })
      );

      expect(json).not.toHaveBeenCalled();
      expectInternalErrorPassedTo(next);
    });

    it('refuses to sort', async () => {
      const { refusal } = await run(
        controller(),
        schemas,
        buildRequest({ params, query: { sort: { sentAt: 'asc' } } })
      );

      expect(refusal).toMatchObject({ statusCode: 400 });
    });
  });

  it('answers an acceptance with the access and nothing else', async () => {
    const access = { locationId: ID, permission: 'editor', since: SENT_AT };
    execute.mockResolvedValue({ ...access, ownerId: random.uuid() });

    const { status, json } = await run(
      new AcceptLocationInvitationController({
        acceptLocationInvitation: useCase
      }),
      answerInvitationRequest,
      buildRequest({ params: { id: ID } })
    );

    expect(execute).toHaveBeenCalledWith(ID, USER.id);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(access);
  });

  it('answers 204 to a person who declines', async () => {
    const { status, end } = await run(
      new DeclineLocationInvitationController({
        declineLocationInvitation: useCase
      }),
      answerInvitationRequest,
      buildRequest({ params: { id: ID } })
    );

    expect(execute).toHaveBeenCalledWith(ID, USER.id);
    expect(status).toHaveBeenCalledWith(204);
    expect(end).toHaveBeenCalled();
  });

  it.each([
    [
      'accepts',
      () =>
        new AcceptLocationInvitationController({
          acceptLocationInvitation: useCase
        })
    ],
    [
      'declines',
      () =>
        new DeclineLocationInvitationController({
          declineLocationInvitation: useCase
        })
    ]
  ])(
    'passes on the refusal of a person who %s',
    async (_answer, controller) => {
      const refusal = new TypeError('refused');
      execute.mockRejectedValue(refusal);

      const { next } = await run(
        controller(),
        answerInvitationRequest,
        buildRequest({ params: { id: ID } })
      );

      expect(next).toHaveBeenCalledWith(refusal);
    }
  );

  describe.each([
    {
      name: 'withdrawing an invited email',
      controller: () =>
        new WithdrawInvitedEmailController({ withdrawInvitedEmail: useCase }),
      schemas: withdrawInvitedEmailRequest,
      params: { id: ID, invitedEmailId: USER.id },
      args: [ID, USER.id, USER.id]
    },
    {
      name: 'revoking an editor',
      controller: () =>
        new RevokeLocationEditorController({ revokeLocationEditor: useCase }),
      schemas: revokeLocationEditorRequest,
      params: { id: ID, editorId: USER.id },
      args: [ID, USER.id, USER.id]
    },
    {
      name: 'leaving a location',
      controller: () => new LeaveLocationController({ leaveLocation: useCase }),
      schemas: leaveLocationRequest,
      params: { id: ID },
      args: [ID, USER.id]
    }
  ])('$name', ({ controller, schemas, params, args }) => {
    it('answers 204', async () => {
      const { status, end } = await run(
        controller(),
        schemas,
        buildRequest({ params })
      );

      expect(execute).toHaveBeenCalledWith(...args);
      expect(status).toHaveBeenCalledWith(204);
      expect(end).toHaveBeenCalled();
    });

    it('passes on a refusal', async () => {
      const refusal = new TypeError('refused');
      execute.mockRejectedValue(refusal);

      const { next } = await run(
        controller(),
        schemas,
        buildRequest({ params })
      );

      expect(next).toHaveBeenCalledWith(refusal);
    });

    it('refuses malformed ids', async () => {
      const { refusal } = await run(
        controller(),
        schemas,
        buildRequest({
          params: Object.fromEntries(
            Object.keys(params).map((key) => [key, 'me'])
          )
        })
      );

      expect(refusal).toMatchObject({ statusCode: 400 });
      expect(execute).not.toHaveBeenCalled();
    });
  });
});
