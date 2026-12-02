import { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { createUserId, type UserId } from '../../../../Auth/domain/UserId.js';
import { AggregateRoot } from '../../../../shared/domain/entities/AggregateRoot.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import {
  type WriteOutcome,
  versionAfter
} from '../../../../shared/domain/repositories/WriteOutcome.js';
import { Metadata } from '../../../../shared/domain/valueObject/Metadata.js';
import { createBedId } from '../../../Beds/domain/BedId.js';
import { createPlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import { createReminderId, type ReminderId } from '../ReminderId.js';
import { DismissalReason } from '../value-objects/DismissalReason.js';
import { ReminderNotes } from '../value-objects/ReminderNotes.js';
import { ReminderTarget } from '../value-objects/ReminderTarget.js';
import type { ReminderChanges } from './types/ReminderChanges.js';
import type { ReminderPrimitives } from './types/ReminderPrimitives.js';
import type { PlannedReminder, ReminderProps } from './types/ReminderProps.js';
import type { ReminderStatus } from './types/ReminderStatus.js';
import type { ReminderType } from './types/ReminderType.js';

const sameText = (
  current: { value: string } | undefined,
  next: { value: string } | null
): boolean => (current?.value ?? null) === (next?.value ?? null);

export class Reminder extends AggregateRoot<ReminderId> {
  private props: Readonly<ReminderProps>;

  private constructor(props: ReminderProps) {
    super(props.id);
    Reminder.assertResolution(props);
    Reminder.assertDismissalReason(props);
    this.props = Object.freeze({ ...props });
  }

  static plan(planned: PlannedReminder, actor: string, at: Date): Reminder {
    return new Reminder({
      ...planned,
      status: 'pending',
      metadata: Metadata.create(actor, at),
      version: 0
    });
  }

  static fromPrimitives(primitives: ReminderPrimitives): Reminder {
    return new Reminder({
      id: createReminderId(primitives.id),
      userId: createUserId(primitives.userId),
      target: ReminderTarget.fromPrimitives({
        scope: primitives.scope,
        bedId: createBedId(primitives.bedId),
        ...(primitives.plantInstanceId !== undefined && {
          plantInstanceId: createPlantInstanceId(primitives.plantInstanceId)
        })
      }),
      type: primitives.type,
      scheduledDate: CalendarDate.parse(
        primitives.scheduledDate,
        'scheduledDate'
      ),
      status: primitives.status,
      resolvedAt: primitives.resolvedAt,
      dismissedReason:
        primitives.dismissedReason === undefined
          ? undefined
          : DismissalReason.create(primitives.dismissedReason),
      notes:
        primitives.notes === undefined
          ? undefined
          : ReminderNotes.create(primitives.notes),
      metadata: Metadata.fromPrimitives(primitives.metadata),
      version: primitives.version
    });
  }

  toPrimitives(): ReminderPrimitives {
    const { props } = this;

    return {
      id: props.id,
      userId: props.userId,
      ...props.target.toPrimitives(),
      type: props.type,
      scheduledDate: props.scheduledDate.toString(),
      status: props.status,
      ...(props.resolvedAt !== undefined && { resolvedAt: props.resolvedAt }),
      ...(props.dismissedReason !== undefined && {
        dismissedReason: props.dismissedReason.value
      }),
      ...(props.notes !== undefined && { notes: props.notes.value }),
      metadata: props.metadata.toPrimitives(),
      version: props.version
    };
  }

  get userId(): UserId {
    return this.props.userId;
  }

  get target(): ReminderTarget {
    return this.props.target;
  }

  get type(): ReminderType {
    return this.props.type;
  }

  get scheduledDate(): CalendarDate {
    return this.props.scheduledDate;
  }

  get status(): ReminderStatus {
    return this.props.status;
  }

  get resolvedAt(): Date | undefined {
    return this.props.resolvedAt;
  }

  get dismissedReason(): string | undefined {
    return this.props.dismissedReason?.value;
  }

  get notes(): string | undefined {
    return this.props.notes?.value;
  }

  get metadata(): Metadata {
    return this.props.metadata;
  }

  get version(): number {
    return this.props.version;
  }

  isPending(): boolean {
    return this.props.status === 'pending';
  }

  complete(actor: string, at: Date): void {
    if (this.props.status === 'completed') return;

    this.commit(
      { status: 'completed', resolvedAt: at, dismissedReason: undefined },
      actor,
      at
    );
  }

  dismiss(reason: DismissalReason | undefined, actor: string, at: Date): void {
    if (this.props.status === 'dismissed') {
      if (reason !== undefined) this.changeDismissalReason(reason, actor, at);
      return;
    }

    this.commit(
      { status: 'dismissed', resolvedAt: at, dismissedReason: reason },
      actor,
      at
    );
  }

  reopen(actor: string, at: Date): void {
    if (this.isPending()) return;

    this.commit(
      { status: 'pending', resolvedAt: undefined, dismissedReason: undefined },
      actor,
      at
    );
  }

  changeDismissalReason(
    reason: DismissalReason | null,
    actor: string,
    at: Date
  ): void {
    if (reason !== null && this.props.status !== 'dismissed') {
      throw new DomainConflictException(
        `Reminder ${this.id} is not dismissed: a dismissal reason needs status dismissed`
      );
    }

    if (sameText(this.props.dismissedReason, reason)) return;

    this.commit({ dismissedReason: reason ?? undefined }, actor, at);
  }

  reschedule(day: CalendarDate, actor: string, at: Date): void {
    this.assertPending('scheduledDate');
    if (day.equals(this.props.scheduledDate)) return;

    this.commit({ scheduledDate: day }, actor, at);
  }

  retype(type: ReminderType, actor: string, at: Date): void {
    this.assertPending('type');
    if (type === this.props.type) return;

    this.commit({ type }, actor, at);
  }

  changeNotes(notes: ReminderNotes | null, actor: string, at: Date): void {
    this.assertPending('notes');
    if (sameText(this.props.notes, notes)) return;

    this.commit({ notes: notes ?? undefined }, actor, at);
  }

  /**
   * Applies a partial update in a fixed order (reopen, details, resolution,
   * reason), so a request can reopen and then edit, or edit and then resolve,
   * whatever the order of its keys.
   */
  revise(changes: ReminderChanges, actor: string, at: Date): void {
    this.reviseReopening(changes, actor, at);
    this.reviseDetails(changes, actor, at);
    this.reviseResolution(changes, actor, at);
    this.reviseReason(changes, actor, at);
  }

  syncVersion(outcome: WriteOutcome): void {
    this.props = Object.freeze({
      ...this.props,
      version: versionAfter(this.props.version, outcome)
    });
  }

  private reviseReopening(
    changes: ReminderChanges,
    actor: string,
    at: Date
  ): void {
    if (changes.status === 'pending') this.reopen(actor, at);
  }

  private reviseDetails(
    changes: ReminderChanges,
    actor: string,
    at: Date
  ): void {
    if (changes.scheduledDate !== undefined) {
      this.reschedule(changes.scheduledDate, actor, at);
    }
    if (changes.type !== undefined) this.retype(changes.type, actor, at);
    if (changes.notes !== undefined) this.changeNotes(changes.notes, actor, at);
  }

  private reviseResolution(
    changes: ReminderChanges,
    actor: string,
    at: Date
  ): void {
    if (changes.status === 'completed') this.complete(actor, at);

    if (changes.status === 'dismissed') {
      this.dismiss(changes.dismissedReason ?? undefined, actor, at);
    }
  }

  private reviseReason(
    changes: ReminderChanges,
    actor: string,
    at: Date
  ): void {
    const reason = changes.dismissedReason;
    if (reason === undefined) return;
    if (reason !== null && changes.status === 'dismissed') return;

    this.changeDismissalReason(reason, actor, at);
  }

  private assertPending(field: string): void {
    if (this.isPending()) return;

    throw new DomainConflictException(
      `Reminder ${this.id} is ${this.props.status}: ${field} changes only while pending`
    );
  }

  private commit(
    changes: Partial<ReminderProps>,
    actor: string,
    at: Date
  ): void {
    const next = {
      ...this.props,
      ...changes,
      metadata: Metadata.update(this.props.metadata, actor, at)
    };

    Reminder.assertResolution(next);
    Reminder.assertDismissalReason(next);
    this.props = Object.freeze(next);
  }

  private static assertResolution(props: ReminderProps): void {
    const resolved = props.status !== 'pending';

    if (resolved !== (props.resolvedAt !== undefined)) {
      throw new InvalidArgumentException(
        'Reminder resolvedAt must be present exactly when it is resolved',
        { resolvedAt: 'must be present exactly when status is not pending' }
      );
    }
  }

  private static assertDismissalReason(props: ReminderProps): void {
    if (props.dismissedReason !== undefined && props.status !== 'dismissed') {
      throw new InvalidArgumentException(
        'Reminder dismissedReason needs status dismissed',
        { dismissedReason: 'must be absent unless status is dismissed' }
      );
    }
  }
}
