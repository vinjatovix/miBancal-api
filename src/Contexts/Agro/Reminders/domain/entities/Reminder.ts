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
import {
  createCultivationLogEntryId,
  type CultivationLogEntryId
} from '../../../CultivationLogs/domain/CultivationLogEntryId.js';
import { createPlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import type { LoggedAction, LoggedEntryKey } from '../LoggedAction.js';
import {
  createReminderId,
  randomReminderId,
  type ReminderId
} from '../ReminderId.js';
import { SYSTEM_ACTOR } from '../systemActor.js';
import { DismissalReason } from '../value-objects/DismissalReason.js';
import { ReminderCause } from '../value-objects/ReminderCause.js';
import {
  type DeferralReason,
  ReminderDeferral
} from '../value-objects/ReminderDeferral.js';
import { ReminderNotes } from '../value-objects/ReminderNotes.js';
import { ReminderProvenance } from '../value-objects/ReminderProvenance.js';
import {
  type CropView,
  ReminderTarget
} from '../value-objects/ReminderTarget.js';
import type { ReminderChanges } from './types/ReminderChanges.js';
import type { ReminderOrigin } from './types/ReminderOrigin.js';
import type { ReminderPrimitives } from './types/ReminderPrimitives.js';
import type {
  PlannedReminder,
  ReminderProps,
  SystemPlannedReminder
} from './types/ReminderProps.js';
import type { ReminderStatus } from './types/ReminderStatus.js';
import {
  isCropDependent,
  isOnlyForWholeBed,
  type ReminderType
} from './types/ReminderType.js';
import {
  type DismissalCode,
  fitsStatus,
  type ResolutionCode
} from './types/ResolutionCode.js';

export type CropReleaseCode = Extract<
  DismissalCode,
  'instanceRemoved' | 'bedRemoved'
>;

export type CropReleaseOutcome = 'dismissed' | 'shrunk' | 'untouched';

export type StoredCrop = {
  id: string;
  removedAt?: Date | string | undefined;
  endReason?: string | undefined;
  reason?: string | undefined;
};

export type CropFollowOutcome =
  { kind: 'unchanged' } | { kind: 'moved'; parts: Reminder[] };

type FollowUpDetails = Pick<
  SystemPlannedReminder,
  'id' | 'target' | 'scheduledDate'
>;

const sameText = (
  current: { value: string } | undefined,
  next: { value: string } | null
): boolean => (current?.value ?? null) === (next?.value ?? null);

// A previous version of the API reopens a reminder and leaves the link behind,
// and the system, which signs with a code, can complete it later.
const recordedEntryIdsOf = ({
  status,
  resolutionCode,
  recordedEntryIds
}: ReminderPrimitives): CultivationLogEntryId[] | undefined =>
  status === 'completed' && resolutionCode === undefined
    ? recordedEntryIds?.map(createCultivationLogEntryId)
    : undefined;

// The same previous version leaves this link behind when it reopens one.
const CODES_OF_AN_ENTRY: readonly (ResolutionCode | undefined)[] = [
  'actionLogged',
  'anomalyRecovered'
] satisfies ResolutionCode[];

const resolvedByEntryOf = ({
  status,
  resolutionCode,
  resolvedByEntry
}: ReminderPrimitives): LoggedEntryKey | undefined =>
  status !== 'pending' && CODES_OF_AN_ENTRY.includes(resolutionCode)
    ? resolvedByEntry
    : undefined;

const keyOf = ({ id, recordedAt }: LoggedEntryKey): LoggedEntryKey => ({
  id: createCultivationLogEntryId(id),
  recordedAt
});

export class Reminder extends AggregateRoot<ReminderId> {
  private props: Readonly<ReminderProps>;

  private constructor(props: ReminderProps) {
    super(props.id);
    Reminder.assertInvariants(props);
    this.props = Object.freeze({ ...props });
  }

  static plan(planned: PlannedReminder, actor: string, at: Date): Reminder {
    const { anomalySlug, ...details } = planned;

    return new Reminder({
      ...details,
      provenance: ReminderProvenance.user(anomalySlug),
      status: 'pending',
      metadata: Metadata.create(actor, at),
      version: 0
    });
  }

  static planBySystem(planned: SystemPlannedReminder, at: Date): Reminder {
    const { anomalySlug, cause, ...details } = planned;

    return new Reminder({
      ...details,
      provenance: ReminderProvenance.system(cause, anomalySlug),
      status: 'pending',
      metadata: Metadata.create(SYSTEM_ACTOR, at),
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
        ...(primitives.plantInstanceIds !== undefined && {
          plantInstanceIds: primitives.plantInstanceIds.map(
            createPlantInstanceId
          )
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
      notesByOther: primitives.notesByOther,
      provenance: ReminderProvenance.fromPrimitives(primitives),
      deferral:
        primitives.deferral === undefined
          ? undefined
          : ReminderDeferral.fromPrimitives(primitives.deferral),
      resolutionCode: primitives.resolutionCode,
      recordedEntryIds: recordedEntryIdsOf(primitives),
      resolvedByEntry: resolvedByEntryOf(primitives),
      changedByPerson: primitives.changedByPerson,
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
      ...(props.notesByOther !== undefined && {
        notesByOther: props.notesByOther
      }),
      ...props.provenance.toPrimitives(),
      ...(props.deferral !== undefined && {
        deferral: props.deferral.toPrimitives()
      }),
      ...(props.resolutionCode !== undefined && {
        resolutionCode: props.resolutionCode
      }),
      ...(props.recordedEntryIds !== undefined && {
        recordedEntryIds: [...props.recordedEntryIds]
      }),
      ...(props.resolvedByEntry !== undefined && {
        resolvedByEntry: { ...props.resolvedByEntry }
      }),
      ...(props.changedByPerson !== undefined && {
        changedByPerson: props.changedByPerson
      }),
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

  get origin(): ReminderOrigin {
    return this.props.provenance.origin;
  }

  get cause(): ReminderCause | undefined {
    return this.props.provenance.cause;
  }

  get anomalySlug(): string | undefined {
    return this.props.provenance.anomalySlug?.value;
  }

  get deferral(): ReminderDeferral | undefined {
    return this.props.deferral;
  }

  get resolutionCode(): ResolutionCode | undefined {
    return this.props.resolutionCode;
  }

  get recordedEntryIds(): readonly CultivationLogEntryId[] | undefined {
    return this.props.recordedEntryIds;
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

  hasRecordedWork(): boolean {
    return this.props.recordedEntryIds !== undefined;
  }

  /** By the work that it recorded, or by what the system did with the entry. */
  isClosedBy({ id, recordedAt }: LoggedEntryKey): boolean {
    const { recordedEntryIds = [], resolvedAt, resolvedByEntry } = this.props;
    const closings = [
      ...recordedEntryIds.map((ownId) => ({
        id: ownId,
        recordedAt: resolvedAt
      })),
      ...(resolvedByEntry === undefined ? [] : [resolvedByEntry])
    ];

    return closings.some(
      (closing) =>
        closing.id === id &&
        closing.recordedAt?.getTime() === recordedAt.getTime()
    );
  }

  /**
   * The last author is not enough: a crop that moves after the change of a
   * person signs as the system again. It still tells the changes made through
   * a previous version of the API, which leaves no mark.
   */
  isUntouchedPlan(): boolean {
    return (
      this.isPending() &&
      this.origin === 'system' &&
      this.props.metadata.updatedBy === SYSTEM_ACTOR &&
      this.props.changedByPerson === undefined
    );
  }

  /** The system signs with a name of its own, so the origin counts too. */
  createdByPerson(username: string): boolean {
    return this.origin === 'user' && this.props.metadata.createdBy === username;
  }

  dependsOnCrops(): boolean {
    return isCropDependent(this.props.type);
  }

  wasPlannedBefore(instant: Date): boolean {
    return this.props.metadata.createdAt < instant;
  }

  isFulfilledBy(action: LoggedAction): boolean {
    return (
      action.type === this.props.type &&
      (this.anomalySlug === undefined ||
        this.anomalySlug === action.anomalySlug)
    );
  }

  isTreatmentAgainst(anomalySlug: string): boolean {
    return this.props.type === 'treatment' && this.anomalySlug === anomalySlug;
  }

  followUp({ id, target, scheduledDate }: FollowUpDetails, at: Date): Reminder {
    return Reminder.planBySystem(
      {
        id,
        userId: this.props.userId,
        target,
        type: this.props.type,
        scheduledDate,
        cause: ReminderCause.followUp(this.props.id)
      },
      at
    );
  }

  complete(actor: string, at: Date): void {
    if (this.props.status === 'completed') return;

    this.commitCompletion({}, actor, at);
  }

  assertAwaitsWork(type: ReminderType): void {
    this.assertNotCompleted();
    this.assertIsOf(type);
  }

  assertRecordedWork(): void {
    if (this.hasRecordedWork()) return;

    throw new DomainConflictException(
      `Reminder ${this.id} holds no work recorded by its completion`
    );
  }

  assertRecordedWorkOf(type: ReminderType): void {
    this.assertRecordedWork();
    this.assertIsOf(type);
  }

  completeWithWork(
    recordedEntryIds: readonly CultivationLogEntryId[],
    actor: string,
    at: Date
  ): void {
    this.assertNotCompleted();

    this.commitCompletion({ recordedEntryIds }, actor, at);
  }

  correctWork(
    recordedEntryIds: readonly CultivationLogEntryId[],
    actor: string,
    at: Date
  ): void {
    this.assertRecordedWork();

    this.commitCompletion({ recordedEntryIds }, actor, at);
  }

  dismiss(reason: DismissalReason | undefined, actor: string, at: Date): void {
    if (this.props.status === 'dismissed') {
      if (reason !== undefined) this.changeDismissalReason(reason, actor, at);
      return;
    }

    this.commit(
      {
        status: 'dismissed',
        resolvedAt: at,
        dismissedReason: reason,
        resolutionCode: undefined,
        recordedEntryIds: undefined,
        resolvedByEntry: undefined
      },
      actor,
      at
    );
  }

  reopen(actor: string, at: Date): void {
    if (this.isPending()) return;

    this.commit(
      {
        status: 'pending',
        resolvedAt: undefined,
        dismissedReason: undefined,
        resolutionCode: undefined,
        recordedEntryIds: undefined,
        resolvedByEntry: undefined
      },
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

    this.commit({ scheduledDate: day, deferral: undefined }, actor, at);
  }

  retype(type: ReminderType, actor: string, at: Date): void {
    this.assertPending('type');
    if (type === this.props.type) return;
    this.assertTypeUnlocked();
    Reminder.assertTypeFitsTarget(type, this.props.target, 'type');

    this.commit({ type }, actor, at);
  }

  changeNotes(notes: ReminderNotes | null, actor: string, at: Date): void {
    this.assertPending('notes');
    if (sameText(this.props.notes, notes)) return;

    this.commit(
      {
        notes: notes ?? undefined,
        notesByOther:
          notes !== null && actor !== this.props.metadata.createdBy
            ? true
            : undefined
      },
      actor,
      at
    );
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

  defer(day: CalendarDate, reason: DeferralReason, at: Date): void {
    this.assertPendingForSystem();
    if (day.equals(this.props.scheduledDate)) return;

    const deferral =
      this.props.deferral?.movedFor(reason) ??
      ReminderDeferral.first(this.props.scheduledDate, reason);

    this.commit({ scheduledDate: day, deferral }, SYSTEM_ACTOR, at);
  }

  completeBySystem(at: Date, entry?: LoggedEntryKey): void {
    this.assertPendingForSystem();

    this.commit(
      {
        status: 'completed',
        resolvedAt: at,
        resolutionCode: 'actionLogged',
        resolvedByEntry: entry && keyOf(entry)
      },
      SYSTEM_ACTOR,
      at
    );
  }

  dismissBySystem(code: DismissalCode, at: Date, entry?: LoggedEntryKey): void {
    this.assertPendingForSystem();

    this.commit(
      {
        status: 'dismissed',
        resolvedAt: at,
        resolutionCode: code,
        resolvedByEntry: entry && keyOf(entry)
      },
      SYSTEM_ACTOR,
      at
    );
  }

  releaseCrops(
    cropIds: readonly string[],
    code: CropReleaseCode,
    at: Date
  ): CropReleaseOutcome {
    this.assertPendingForSystem();

    const release = this.props.target.release(cropIds);

    switch (release.kind) {
      case 'untouched':
        return 'untouched';
      case 'emptied':
        this.dismissBySystem(code, at);
        return 'dismissed';
      case 'shrunk':
        this.commit({ target: release.target }, SYSTEM_ACTOR, at);
        return 'shrunk';
    }
  }

  settleCrops(crops: readonly StoredCrop[], at: Date): CropReleaseOutcome {
    this.assertPendingForSystem();

    const targetIds = this.target.plantInstanceIds;
    if (targetIds === undefined || targetIds.length === 0) {
      return 'untouched';
    }

    const cropMap = new Map<string, StoredCrop>();
    for (const crop of crops) {
      cropMap.set(crop.id, crop);
    }

    const relevantCrops = targetIds
      .map((id) => cropMap.get(id))
      .filter((crop): crop is StoredCrop => crop !== undefined);

    const activeCrops = relevantCrops.filter(
      (crop) => crop.removedAt === undefined
    );

    if (activeCrops.length > 0) {
      const keepSet = new Set(activeCrops.map((c) => c.id));
      const releasedIds = targetIds.filter((id) => !keepSet.has(id));
      const release = this.props.target.release(releasedIds);

      if (release.kind === 'shrunk') {
        this.commit({ target: release.target }, SYSTEM_ACTOR, at);
        return 'shrunk';
      }

      return 'untouched';
    }

    if (this.type === 'thinning' && relevantCrops.length > 0) {
      const toTime = (d: Date | string): number =>
        d instanceof Date ? d.getTime() : new Date(d).getTime();

      const times = relevantCrops.map((c) => toTime(c.removedAt!));
      const latestTime = Math.max(...times);
      const lastGroup = relevantCrops.filter(
        (c) => toTime(c.removedAt!) === latestTime
      );

      const hasThinned = lastGroup.some(
        (c) => (c.endReason ?? c.reason) === 'thinned'
      );

      if (hasThinned) {
        const keepSet = new Set(lastGroup.map((c) => c.id));
        const releasedIds = targetIds.filter((id) => !keepSet.has(id));
        const release = this.props.target.release(releasedIds);

        if (release.kind === 'shrunk') {
          this.commit({ target: release.target }, SYSTEM_ACTOR, at);
          return 'shrunk';
        }

        return 'untouched';
      }
    }

    this.dismissBySystem('instanceRemoved', at);
    return 'dismissed';
  }

  /**
   * Goes where its crops are and gives back one new reminder per other bed.
   * A part takes the version that this one gets when it is written: a new
   * version next to an older history would tell that it was separated.
   */
  followCrops(
    crops: readonly CropView[],
    actor: string,
    at: Date
  ): CropFollowOutcome {
    this.rejectUnlessPending('only a pending reminder follows its crops');

    const placement = this.props.target.following(crops);
    if (placement.kind === 'unchanged') return placement;

    this.commit({ target: placement.target }, actor, at);

    return {
      kind: 'moved',
      parts: placement.parts.map((target) => this.separated(target))
    };
  }

  syncVersion(outcome: WriteOutcome): void {
    this.props = Object.freeze({
      ...this.props,
      version: versionAfter(this.props.version, outcome)
    });
  }

  private separated(target: ReminderTarget): Reminder {
    return new Reminder({
      ...this.props,
      id: randomReminderId(),
      target,
      version: versionAfter(this.props.version, 'written')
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
    this.rejectUnlessPending(`${field} changes only while pending`);
  }

  private assertPendingForSystem(): void {
    this.rejectUnlessPending('the system acts only on pending reminders');
  }

  private rejectUnlessPending(rule: string): void {
    if (this.isPending()) return;

    throw new DomainConflictException(
      `Reminder ${this.id} is ${this.props.status}: ${rule}`
    );
  }

  private assertTypeUnlocked(): void {
    if (!this.props.provenance.locksType) return;

    throw new DomainConflictException(
      `Reminder ${this.id} is system-made or linked to an anomaly: its type cannot change`
    );
  }

  private assertIsOf(type: ReminderType): void {
    if (type === this.props.type) return;

    throw new DomainConflictException(
      `Reminder ${this.id} is a ${this.props.type}, not a ${type}`
    );
  }

  private assertNotCompleted(): void {
    if (this.props.status !== 'completed') return;

    throw new DomainConflictException(
      `Reminder ${this.id} is already completed`
    );
  }

  private commitCompletion(
    work: Pick<ReminderProps, 'recordedEntryIds'>,
    actor: string,
    at: Date
  ): void {
    this.commit(
      {
        ...work,
        status: 'completed',
        resolvedAt: at,
        dismissedReason: undefined,
        resolutionCode: undefined,
        resolvedByEntry: undefined
      },
      actor,
      at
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
      changedByPerson: this.markAfterChangeBy(actor),
      metadata: Metadata.update(this.props.metadata, actor, at)
    };

    Reminder.assertInvariants(next);
    this.props = Object.freeze(next);
  }

  private markAfterChangeBy(actor: string): true | undefined {
    return this.origin === 'system' && actor !== SYSTEM_ACTOR
      ? true
      : this.props.changedByPerson;
  }

  private static assertInvariants(props: ReminderProps): void {
    Reminder.assertTypeFitsTarget(props.type, props.target, 'scope');
    Reminder.assertResolution(props);
    Reminder.assertDismissalReason(props);
    Reminder.assertAnomalySlugOnTreatment(props);
    Reminder.assertResolutionCodeFitsStatus(props);
  }

  private static assertTypeFitsTarget(
    type: ReminderType,
    { scope }: ReminderTarget,
    field: 'type' | 'scope'
  ): void {
    if (isOnlyForWholeBed(type) && scope !== 'bed') {
      throw new InvalidArgumentException(
        `A ${type} is planned for a whole bed`,
        { [field]: `does not fit: a ${type} needs the scope bed` }
      );
    }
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

  private static assertAnomalySlugOnTreatment(props: ReminderProps): void {
    if (
      props.provenance.anomalySlug !== undefined &&
      props.type !== 'treatment'
    ) {
      throw new InvalidArgumentException(
        'Reminder anomalySlug needs type treatment',
        { anomalySlug: 'is only allowed when the type is treatment' }
      );
    }
  }

  private static assertResolutionCodeFitsStatus(props: ReminderProps): void {
    const code = props.resolutionCode;

    if (code !== undefined && !fitsStatus(code, props.status)) {
      throw new InvalidArgumentException(
        `Reminder resolutionCode ${code} does not fit status ${props.status}`,
        { resolutionCode: `does not fit status ${props.status}` }
      );
    }
  }
}
