import type { NextFunction } from 'express';
import type { Mock } from 'vitest';

import { errorHandler } from '../../../../../src/apps/agroApi/middlewares/errorHandler.js';
import type { BedId } from '../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { LogEntryComposer } from '../../../../../src/Contexts/Agro/CultivationLogs/application/services/LogEntryComposer.js';
import { DeleteCultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/DeleteCultivationLogEntry.js';
import { RecordCultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/RecordCultivationLogEntry.js';
import { MailerLocationInvitationNotifier } from '../../../../../src/Contexts/Agro/LocationSharing/application/notifications/MailerLocationInvitationNotifier.js';
import { AcceptLocationInvitation } from '../../../../../src/Contexts/Agro/LocationSharing/application/useCases/AcceptLocationInvitation.js';
import { DeclineLocationInvitation } from '../../../../../src/Contexts/Agro/LocationSharing/application/useCases/DeclineLocationInvitation.js';
import { InviteToLocation } from '../../../../../src/Contexts/Agro/LocationSharing/application/useCases/InviteToLocation.js';
import { LeaveLocation } from '../../../../../src/Contexts/Agro/LocationSharing/application/useCases/LeaveLocation.js';
import { RevokeLocationEditor } from '../../../../../src/Contexts/Agro/LocationSharing/application/useCases/RevokeLocationEditor.js';
import { ReminderReopener } from '../../../../../src/Contexts/Agro/Reminders/application/services/ReminderReopener.js';
import { CreateReminder } from '../../../../../src/Contexts/Agro/Reminders/application/useCases/CreateReminder.js';
import { DeleteReminder } from '../../../../../src/Contexts/Agro/Reminders/application/useCases/DeleteReminder.js';
import { UpdateReminder } from '../../../../../src/Contexts/Agro/Reminders/application/useCases/UpdateReminder.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import {
  type Mailer,
  MailDeliveryException
} from '../../../../../src/Contexts/shared/application/mailer/index.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { DomainEvent } from '../../../../../src/Contexts/shared/domain/events/index.js';
import { InProcessBackgroundTasks } from '../../../../../src/Contexts/shared/infrastructure/background/InProcessBackgroundTasks.js';
import {
  buildRequest,
  buildResponse
} from '../../../../apps/agroApi/shared/fixtures/httpFakes.js';
import { UnitOfWorkMock } from '../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../shared/fixtures/random.js';
import { AnomalyRepositoryMock } from '../../Anomalies/__mocks__/AnomalyRepositoryMock.js';
import { CultivationLogEntryRepositoryMock } from '../../CultivationLogs/__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { GardenInputRepositoryMock } from '../../GardenInputs/__mocks__/GardenInputRepositoryMock.js';
import { PlantRepositoryMock } from '../../Plants/__mocks__/PlantRepositoryMock.js';
import { ActiveAnomalySlugReaderMock } from '../../Reminders/__mocks__/ActiveAnomalySlugReaderMock.js';
import { ReminderRepositoryMock } from '../../Reminders/__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../Reminders/domain/mothers/ReminderMother.js';
import { GUEST_EMAIL, SharingDesk } from '../fixtures/SharingDesk.js';

const REFUSED_EMAIL = 'guest@yopmail.com';

describe('what sharing a location logs', () => {
  let desk: SharingDesk;
  let backgroundTasks: InProcessBackgroundTasks;

  const failingMailer: Mailer = {
    send: (message) =>
      Promise.reject(
        new MailDeliveryException({
          reason: 'unavailable',
          recipientDomain: message.recipientDomain()
        })
      )
  };

  const loggedText = (): string => {
    const { debug, info, warn, error } = desk.logger;

    return [debug, info, warn, error]
      .flatMap(({ mock }) => mock.calls.flat())
      .map((part) =>
        part instanceof Error
          ? `${part.message} ${part.stack}`
          : JSON.stringify(part)
      )
      .join('\n');
  };

  const expectNoPersonalData = (): void => {
    const { owner, editor, shared } = desk.garden;
    const text = loggedText();

    for (const secret of [
      owner.username,
      owner.email,
      editor.username,
      editor.email,
      desk.guest.username,
      GUEST_EMAIL,
      REFUSED_EMAIL,
      shared.name
    ]) {
      expect(text).not.toContain(secret);
    }
  };

  const invite = (email: string): Promise<unknown> =>
    new InviteToLocation({
      ...desk.dependencies(),
      locationInvitationNotifier: new MailerLocationInvitationNotifier({
        mailer: failingMailer,
        backgroundTasks,
        frontendBaseUrl: 'https://app.example.com'
      })
    }).execute({ locationId: desk.garden.shared.id, email }, desk.garden.owner);

  const pendingInvitationId = (): string => {
    const id = desk.invitedEmailRepository.stored()[0]?.invitation?.id;
    if (id === undefined) throw new TypeError('No invitation is stored');

    return id;
  };

  beforeEach(() => {
    desk = new SharingDesk();
    desk.registerGuest();
    backgroundTasks = new InProcessBackgroundTasks({ logger: desk.logger });
  });

  it('names people only by account id when they are invited, answer, are revoked and leave', async () => {
    const { shared, owner, editor, locationAccessRepository } = desk.garden;
    const dependencies = desk.dependencies();

    await invite(GUEST_EMAIL);
    await new DeclineLocationInvitation(dependencies).execute(
      pendingInvitationId(),
      desk.guest.id
    );
    await invite(GUEST_EMAIL);
    await backgroundTasks.idle();
    await new AcceptLocationInvitation(dependencies).execute(
      pendingInvitationId(),
      desk.guest.id
    );
    await new LeaveLocation(dependencies).execute(shared.id, editor.id);
    const [guestAccess] = locationAccessRepository.stored();
    await new RevokeLocationEditor(dependencies).execute(
      shared.id,
      guestAccess?.id ?? '',
      owner.id
    );

    expect(desk.logger.info.mock.calls.map(([message]) => message)).toEqual([
      'Location access granted',
      'Location access left',
      'Location access revoked'
    ]);
    expect(desk.logger.warn).toHaveBeenCalledTimes(2);
    expectNoPersonalData();
  });

  it('keeps the address of an email whose domain is refused out of the refusal, the answer and the log', async () => {
    const refusal: unknown = await invite(REFUSED_EMAIL).catch(
      (error: unknown) => error
    );
    if (!(refusal instanceof InvalidArgumentException)) {
      throw new TypeError('The email was not refused');
    }
    const { res, json } = buildResponse();

    errorHandler({ logger: desk.logger })(
      refusal,
      buildRequest(),
      res,
      vi.fn() as NextFunction
    );

    expect(refusal.stack).not.toContain(REFUSED_EMAIL);
    expect(json).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(json.mock.calls)).not.toContain(REFUSED_EMAIL);
    expectNoPersonalData();
  });

  describe('when an editor works in the garden', () => {
    const DAY = new Date('2026-12-10T18:20:00.000Z');
    let entries: CultivationLogEntryRepositoryMock;
    let reminders: ReminderRepositoryMock;
    let publish: Mock<(...args: [DomainEvent[]]) => Promise<void>>;
    let bedId: BedId;

    const answersTo = async (
      attempts: readonly (() => Promise<unknown>)[]
    ): Promise<(number | undefined)[]> => {
      const statuses: (number | undefined)[] = [];
      for (const attempt of attempts) {
        const { res, status } = buildResponse();
        await attempt().catch((error: unknown) => {
          errorHandler({ logger: desk.logger })(
            error as Error,
            buildRequest(),
            res,
            vi.fn() as NextFunction
          );
        });
        const [answer] = status.mock.calls as [number][];
        statuses.push(answer?.[0]);
      }

      return statuses;
    };

    const recordAs = ({ id: userId, username }: UserSessionInfo) => {
      const { bedRepository, locationRepository, gardenAccess } = desk.garden;

      return new RecordCultivationLogEntry({
        cultivationLogEntryRepository: entries,
        logEntryComposer: new LogEntryComposer({
          bedRepository,
          locationRepository,
          gardenAccess,
          plantRepository: new PlantRepositoryMock(),
          gardenInputRepository: new GardenInputRepositoryMock(),
          anomalyRepository: new AnomalyRepositoryMock()
        }),
        eventBus: { publish, subscribe: vi.fn() },
        unitOfWork: desk.unitOfWork,
        clock: () => DAY
      }).execute(
        CultivationLogEntryMother.input(
          { type: 'watering', scope: 'bed' },
          { bedId, userId, recordedBy: username }
        )
      );
    };

    const planAs = ({ id: userId, username }: UserSessionInfo) =>
      new CreateReminder({
        reminderRepository: reminders,
        gardenAccess: desk.garden.gardenAccess,
        anomalyReadRepository: new ActiveAnomalySlugReaderMock(),
        clock: () => DAY
      }).execute(
        {
          id: random.uuid(),
          userId,
          scope: 'bed',
          bedId,
          type: 'watering',
          scheduledDate: '2026-12-12'
        },
        username
      );

    const deleteEntryAs = (
      id: string,
      { id: userId, username }: UserSessionInfo
    ) =>
      new DeleteCultivationLogEntry({
        cultivationLogEntryRepository: entries,
        gardenAccess: desk.garden.gardenAccess,
        bedRepository: desk.garden.bedRepository,
        plantInstanceRepository: desk.garden.plantInstanceRepository,
        entryDeletionFollower: { follow: () => Promise.resolve() },
        unitOfWork: new UnitOfWorkMock(),
        clock: () => new Date()
      }).execute({ id, userId, username });

    const deleteReminderAs = (
      id: string,
      { id: userId, username }: UserSessionInfo
    ) =>
      new DeleteReminder({
        reminderRepository: reminders,
        gardenAccess: desk.garden.gardenAccess
      }).execute({ id, userId, username }, [0]);

    const reopenReminderAs = (
      id: string,
      { id: userId, username }: UserSessionInfo
    ) =>
      new UpdateReminder({
        reminderRepository: reminders,
        reminderReopener: new ReminderReopener({
          reminderRepository: reminders,
          plantInstanceRepository: desk.garden.plantInstanceRepository,
          gardenAccess: desk.garden.gardenAccess
        }),
        gardenAccess: desk.garden.gardenAccess,
        unitOfWork: desk.unitOfWork,
        clock: () => DAY
      }).execute({ id, userId, status: 'pending' }, username, [0]);

    const finishedForCropThatLeft = (): string => {
      const { garden } = desk;
      const crop = garden.addCrop(garden.addBed(garden.unshared));
      const reminder = ReminderMother.forCrops(bedId, [crop.id], {
        userId: garden.owner.id,
        status: 'completed',
        resolvedAt: ReminderMother.RESOLVED_AT
      });
      reminders.addToStorage(reminder);

      return reminder.id;
    };

    beforeEach(() => {
      entries = new CultivationLogEntryRepositoryMock();
      reminders = new ReminderRepositoryMock();
      publish = vi
        .fn<(...args: [DomainEvent[]]) => Promise<void>>()
        .mockResolvedValue();
      bedId = desk.garden.addBed(desk.garden.shared).id;
    });

    it('names nobody in the log nor in the events when they record, plan, delete and are refused', async () => {
      const { owner, editor, stranger } = desk.garden;
      const ownEntry = await recordAs(editor);
      const ownersEntry = await recordAs(owner);
      const ownReminder = await planAs(editor);
      const ownersReminder = await planAs(owner);

      expect(
        await answersTo([
          () => deleteEntryAs(ownersEntry.id, editor),
          () => deleteReminderAs(ownersReminder.id, editor),
          () => reopenReminderAs(finishedForCropThatLeft(), editor),
          () => deleteEntryAs(ownersEntry.id, stranger),
          () => recordAs(stranger),
          () => planAs(stranger),
          () => deleteEntryAs(ownEntry.id, editor),
          () => deleteReminderAs(ownReminder.id, editor)
        ])
      ).toEqual([403, 403, 403, 404, 404, 404, undefined, undefined]);

      expectNoPersonalData();
      const events = publish.mock.calls.flatMap(([published]) => published);
      expect(events.map(({ eventName }) => eventName)).toEqual([
        'cultivation-log-entry.recorded',
        'cultivation-log-entry.recorded'
      ]);
      for (const { username } of [owner, editor]) {
        expect(JSON.stringify(events)).not.toContain(username);
      }
    });
  });
});
