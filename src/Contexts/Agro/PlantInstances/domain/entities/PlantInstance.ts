import { hasStateChanged } from '../../../../../shared/domain/diff/hasStateChanged.js';
import { patchField } from '../../../../../shared/domain/utils/patchField.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../shared/domain/value-objects/index.js';
import { createUserId, type UserId } from '../../../../Auth/domain/UserId.js';
import { AggregateRoot } from '../../../../shared/domain/entities/AggregateRoot.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import type { Serializable } from '../../../../shared/domain/interfaces/Serializable.js';
import {
  type WriteOutcome,
  versionAfter
} from '../../../../shared/domain/repositories/WriteOutcome.js';
import { Metadata } from '../../../../shared/domain/valueObject/Metadata.js';
import { createBedId, type BedId } from '../../../Beds/domain/BedId.js';
import type { BedType } from '../../../Beds/domain/valueObjects/BedType.js';
import { createPlantId, type PlantId } from '../../../Plants/domain/PlantId.js';
import {
  createSeedLotId,
  type SeedLotId
} from '../../../SeedLots/domain/SeedLotId.js';
import { bedEntryDayOf, type BedEntryDays } from '../bedEntryDay.js';
import { boughtSeedlingAfter } from '../boughtSeedlingAfter.js';
import { defaultGrowthStatusFor } from '../defaultGrowthStatusFor.js';
import {
  PlantInstanceRemoved,
  PlantInstanceTransplanted
} from '../events/index.js';
import {
  assertGerminatedNotBeforeSowing,
  assertGerminatedNotInFuture
} from '../germinationDay.js';
import { growthStatusAfterTransplant } from '../growthStatusAfterTransplant.js';
import { createHoleId, type HoleId } from '../HoleId.js';
import {
  createPlantInstanceId,
  type PlantInstanceId,
  randomPlantInstanceId
} from '../PlantInstanceId.js';
import {
  assertSeedSourceFits,
  refuseSourceOfArrivedCrop
} from '../seedSourceRules.js';
import { Arrival, BoughtSeedling } from '../value-objects/index.js';
import {
  TransplantRecord,
  type TransplantRecordProps
} from './TransplantRecord.js';
import {
  CropEndReason,
  type CropEnding,
  type CropGrowthStatus,
  type CropHandover,
  type CropResidence,
  type CropSite,
  type CropStart,
  type CropTransplant,
  type EndedStay,
  endsCropThatNeverGrew,
  finalGrowthStatusOf,
  isPresenceEnd,
  isPresenceEnding,
  isTerminalGrowthStatus,
  PlantInstanceLifecycleStatus,
  type PlantInstanceDetailChanges,
  type PlantInstancePrimitives,
  type PlantInstanceProps,
  TRANSPLANTED
} from './types/index.js';

type PlantInstanceState = PlantInstanceProps & { version: number };
type PlantInstanceDetails = Pick<
  PlantInstanceProps,
  | 'growthStatus'
  | 'variety'
  | 'notes'
  | 'sownAt'
  | 'boughtSeedling'
  | 'arrival'
  | 'sownHere'
  | 'seedLotId'
  | 'germinatedAt'
>;
type SowingDays = Pick<
  PlantInstanceProps,
  'sownAt' | 'boughtSeedling' | 'arrival'
>;
type PlantInstanceMutationChanges = Partial<
  Omit<PlantInstanceProps, 'id' | 'userId' | 'plantId' | 'metadata' | 'version'>
>;
type StoredTransplants = Pick<
  PlantInstancePrimitives,
  'transplantedAt' | 'transplants'
>;

const residenceIn = (
  bedId: BedId,
  locationId: string | undefined,
  from: CalendarDate
): CropResidence => ({
  bedId,
  ...(locationId !== undefined && { locationId }),
  from
});

const isSupersededBy = (
  segment: CropResidence,
  next: CropResidence | undefined
): boolean => next?.from.equals(segment.from) === true;

const recordOf = ({ from, to, on }: CropTransplant): TransplantRecordProps => ({
  transplantedAt: on,
  fromBedId: from.bedId,
  ...(from.locationId !== undefined && { fromLocationId: from.locationId }),
  toBedId: to.bedId,
  ...(to.locationId !== undefined && { toLocationId: to.locationId })
});

const detailsSnapshot = ({
  growthStatus,
  variety,
  notes,
  sownAt,
  boughtSeedling,
  sownHere,
  seedLotId,
  germinatedAt
}: PlantInstanceDetails): Record<string, string | boolean | undefined> => ({
  growthStatus,
  variety,
  notes,
  sownAt: sownAt.toString(),
  plantedAt: boughtSeedling?.plantedAt.toString(),
  sownAtEstimated: boughtSeedling?.sownAtEstimated,
  nursery: boughtSeedling?.nursery,
  sownHere,
  seedLotId,
  germinatedAt: germinatedAt?.toString()
});

const seedSourceProps = ({
  sownHere,
  seedLotId,
  holeId,
  germinatedAt
}: PlantInstancePrimitives): Pick<
  PlantInstanceProps,
  'sownHere' | 'seedLotId' | 'holeId' | 'germinatedAt'
> => ({
  ...(sownHere !== undefined && { sownHere }),
  ...(seedLotId !== undefined && { seedLotId: createSeedLotId(seedLotId) }),
  ...(holeId !== undefined && { holeId: createHoleId(holeId) }),
  ...(germinatedAt !== undefined && {
    germinatedAt: CalendarDate.parse(germinatedAt, 'germinatedAt')
  })
});

// The field a germination-day conflict is reported on: the one the request
// changed, so a moved sowing day is blamed and not the untouched sprout day.
const germinationConflictField = (
  changes: PlantInstanceDetailChanges
): 'germinatedAt' | 'sownAt' =>
  changes.germinatedAt === undefined && changes.sownAt !== undefined
    ? 'sownAt'
    : 'germinatedAt';

const arrivalAfter = (
  sownAt: CalendarDate | undefined,
  { sownAt: current, arrival }: PlantInstanceProps
): Arrival | undefined =>
  sownAt === undefined || sownAt.equals(current)
    ? arrival
    : arrival?.withKnownSowingDay();

const confirmationAfter = (
  { sownHere, boughtSeedling }: PlantInstanceDetailChanges,
  current: true | undefined
): true | undefined => {
  if (sownHere !== undefined) return sownHere || undefined;

  return boughtSeedling ? undefined : current;
};

export class PlantInstance
  extends AggregateRoot<PlantInstanceId>
  implements Serializable<PlantInstancePrimitives>
{
  private props: Readonly<PlantInstanceState>;

  constructor(props: PlantInstanceProps) {
    super(props.id);
    this.assertInvariants(props);

    this.props = Object.freeze({
      ...props,
      version: props.version ?? 0
    });
  }

  get userId(): UserId {
    return this.props.userId;
  }

  get bedId(): BedId {
    return this.props.bedId;
  }

  get plantId(): PlantId {
    return this.props.plantId;
  }

  get position(): Coordinates | undefined {
    return this.props.position;
  }

  get growthStatus(): CropGrowthStatus {
    return this.props.growthStatus;
  }

  get instanceStatus(): PlantInstanceLifecycleStatus {
    return this.props.instanceStatus;
  }

  get sownAt(): CalendarDate {
    return this.props.sownAt;
  }

  get boughtSeedling(): BoughtSeedling | undefined {
    return this.props.boughtSeedling;
  }

  get arrival(): Arrival | undefined {
    return this.props.arrival;
  }

  get sownHere(): true | undefined {
    return this.props.sownHere;
  }

  /** `undefined` while nobody says how the crop began in the garden. */
  get start(): CropStart | undefined {
    const { sownHere, sownAt, boughtSeedling, endReason } = this.props;
    const bedId = this.firstBedId;
    if (endReason === CropEndReason.MISTAKE) return undefined;
    if (boughtSeedling === undefined) {
      return sownHere && { type: 'sowing', bedId, day: sownAt };
    }
    const { plantedAt, nursery } = boughtSeedling;

    return {
      type: 'seedlingPlanting',
      bedId,
      day: plantedAt,
      ...(nursery !== undefined && { nursery })
    };
  }

  private get firstBedId(): BedId {
    return this.history()[0]?.fromBedId ?? this.props.bedId;
  }

  get seedLotId(): SeedLotId | undefined {
    return this.props.seedLotId;
  }

  get holeId(): HoleId | undefined {
    return this.props.holeId;
  }

  get germinatedAt(): CalendarDate | undefined {
    return this.props.germinatedAt;
  }

  get transplantedAt(): CalendarDate | undefined {
    return this.latestTransplant()?.transplantedAt;
  }

  get transplants(): TransplantRecord[] {
    return [...this.history()];
  }

  get removedAt(): Date | undefined {
    return this.props.removedAt;
  }

  get endReason(): CropEndReason | undefined {
    return this.props.endReason;
  }

  get endedAt(): CalendarDate | undefined {
    return this.props.endedAt;
  }

  get variety(): string | undefined {
    return this.props.variety;
  }

  get notes(): string | undefined {
    return this.props.notes;
  }

  get metadata(): Metadata {
    return this.props.metadata;
  }

  get version(): number {
    return this.props.version;
  }

  isLiving(): boolean {
    return (
      this.props.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE &&
      !isTerminalGrowthStatus(this.props.growthStatus)
    );
  }

  /** PATCH semantics: `undefined` keeps a field, `null` clears it. */
  updateDetails(
    changes: PlantInstanceDetailChanges,
    actingUser: string,
    at: Date = new Date()
  ): void {
    if (this.props.instanceStatus === PlantInstanceLifecycleStatus.REMOVED) {
      throw new DomainConflictException(
        'Cannot update a removed plant instance'
      );
    }

    this.assertVariety(changes.variety ?? undefined);
    this.assertNotes(changes.notes ?? undefined);
    this.assertAcceptsSeedling(changes.boughtSeedling);

    const after: PlantInstanceDetails = {
      growthStatus: changes.growthStatus ?? this.props.growthStatus,
      variety: patchField(changes.variety, this.props.variety),
      notes: patchField(changes.notes, this.props.notes),
      sownAt: changes.sownAt ?? this.props.sownAt,
      boughtSeedling: boughtSeedlingAfter(
        changes.boughtSeedling,
        this.props.boughtSeedling
      ),
      arrival: arrivalAfter(changes.sownAt, this.props),
      sownHere: confirmationAfter(changes, this.props.sownHere),
      seedLotId: patchField(changes.seedLotId, this.props.seedLotId),
      germinatedAt: patchField(changes.germinatedAt, this.props.germinatedAt)
    };

    if (!hasStateChanged(detailsSnapshot(this.props), detailsSnapshot(after))) {
      return;
    }

    this.assertDetailsConsistent(after, changes, at);
    this.commit(after, actingUser, at);
  }

  private assertDetailsConsistent(
    after: PlantInstanceDetails,
    changes: PlantInstanceDetailChanges,
    at: Date
  ): void {
    this.assertDayOrder(after, this.history());
    assertSeedSourceFits({ ...after, holeId: this.props.holeId });
    assertGerminatedNotBeforeSowing(
      after.germinatedAt,
      after.sownAt,
      germinationConflictField(changes)
    );

    if (changes.germinatedAt instanceof CalendarDate) {
      assertGerminatedNotInFuture(changes.germinatedAt, at);
    }

    if (after.sownHere && (changes.sownHere || changes.sownAt)) {
      this.assertSowingStarted(
        after.sownAt,
        at,
        changes.sownHere ? 'sownHere' : 'sownAt'
      );
    }
  }

  /** Not an invariant: a stored crop is read without knowing the present day. */
  assertConfirmedSowingStarted(at: Date): void {
    if (this.props.sownHere) {
      this.assertSowingStarted(this.props.sownAt, at, 'sownHere');
    }
  }

  private assertSowingStarted(
    sownAt: CalendarDate,
    at: Date,
    field: 'sownHere' | 'sownAt'
  ): void {
    if (CalendarDate.latestDayOnEarth(at).isBefore(sownAt)) {
      throw new InvalidArgumentException(
        'A sowing cannot be confirmed before its day',
        { [field]: 'needs a sowing day that has started' }
      );
    }
  }

  // Refused before the change is merged: the merge would ask for a planting
  // day, which is not the reason.
  private assertAcceptsSeedling(
    change: PlantInstanceDetailChanges['boughtSeedling']
  ): void {
    if (
      this.props.arrival !== undefined &&
      change !== undefined &&
      change !== null
    ) {
      refuseSourceOfArrivedCrop('boughtSeedling');
    }
  }

  transplantTo(
    move: CropTransplant,
    actingUser: string,
    at: Date = new Date()
  ): void {
    this.assertActive('Cannot transplant a removed plant instance');
    this.assertLeavesCurrentBed(move.from);
    this.assertTargetIsAnotherBed(move.to);
    this.assertStillGrowing('transplanted');
    this.assertTransplantNotBeforeFirstBedDay(move.on);
    this.assertTransplantNotBeforeLatest(move.on);
    this.assertCoordinatesInvariants(move.position);

    this.commit(
      {
        bedId: move.to.bedId,
        position: move.position,
        growthStatus: growthStatusAfterTransplant(
          this.props.growthStatus,
          move.to.bedType
        ),
        transplants: [
          ...this.history(),
          TransplantRecord.create(recordOf(move))
        ]
      },
      actingUser,
      at
    );
    this.record(
      new PlantInstanceTransplanted(
        {
          plantInstanceId: this.id,
          ownerId: this.props.userId,
          fromBedId: move.from.bedId,
          toBedId: move.to.bedId,
          toSeedbed: move.to.bedType === 'seedbed',
          transplantedAt: move.on.toString(),
          transplantedBy: actingUser
        },
        at
      )
    );
  }

  residences(): CropResidence[] {
    const history = this.history();
    const first = history[0];
    const initial = first
      ? residenceIn(first.fromBedId, first.fromLocationId, this.firstBedDay())
      : residenceIn(this.props.bedId, undefined, this.firstBedDay());
    const segments = [
      initial,
      ...history.map((entry) =>
        residenceIn(entry.toBedId, entry.toLocationId, entry.transplantedAt)
      )
    ];

    return segments.filter(
      (segment, index) => !isSupersededBy(segment, segments[index + 1])
    );
  }

  endedStays(): EndedStay[] {
    const residences = this.residences();
    const left = this.leftStays(residences);
    const current = residences.at(-1);
    const { removedAt } = this.props;

    return removedAt === undefined || current === undefined
      ? left
      : [...left, this.lastStay(current, removedAt)];
  }

  bedOn(day: CalendarDate): BedId | undefined {
    if (this.lastPossibleDay()?.isBefore(day) === true) return undefined;

    return this.residences().findLast(({ from }) => !day.isBefore(from))?.bedId;
  }

  /** Unlike `isLiving`, it holds for a crop that grew and was removed. */
  countsAsGrowing(): boolean {
    return (
      !this.standsFinished() && !endsCropThatNeverGrew(this.props.endReason)
    );
  }

  wasRemovedBefore(instant: Date): boolean {
    const { removedAt } = this.props;

    return removedAt !== undefined && removedAt < instant;
  }

  hasMoved({
    on,
    fromBedId,
    toBedId
  }: {
    on: CalendarDate;
    fromBedId: BedId;
    toBedId: BedId;
  }): boolean {
    return this.history().some(
      (move) =>
        move.transplantedAt.equals(on) &&
        move.fromBedId === fromBedId &&
        move.toBedId === toBedId
    );
  }

  movesOn(day: CalendarDate): number {
    return this.history().filter(({ transplantedAt }) =>
      transplantedAt.equals(day)
    ).length;
  }

  moveTo(
    newPosition: Coordinates,
    actingUser: string,
    at: Date = new Date()
  ): void {
    if (this.props.instanceStatus === PlantInstanceLifecycleStatus.REMOVED) {
      throw new DomainConflictException('Cannot move a removed plant instance');
    }

    if (newPosition.x < 0 || newPosition.y < 0) {
      throw new InvalidArgumentException(
        'PlantInstance coordinates must be non-negative'
      );
    }

    const before = this.props.position
      ? { x: this.props.position.x, y: this.props.position.y }
      : {};
    const after = { x: newPosition.x, y: newPosition.y };

    if (!hasStateChanged(before, after)) {
      return;
    }

    this.commit({ position: newPosition }, actingUser, at);
  }

  markAsRemoved(
    ending: CropEnding,
    actingUser: string,
    at: Date = new Date()
  ): void {
    this.assertActive('Plant instance is already removed');
    this.assertCanEndAs(ending);

    this.close(
      {
        ...this.endingChanges(ending, at),
        ...(ending.reason === CropEndReason.MISTAKE && { sownHere: undefined }),
        endReason: ending.reason
      },
      actingUser,
      at
    );
  }

  assertCanBeHandedOver(): void {
    this.assertActive('Cannot hand over a removed plant instance');
    this.assertStillGrowing('handed over');
  }

  handOver(on: CalendarDate, actingUser: string, at: Date = new Date()): void {
    this.assertCanBeHandedOver();
    this.assertEndDayWithinBounds(on, at);

    this.close(
      { endReason: CropEndReason.HANDED_OVER, endedAt: on },
      actingUser,
      at
    );
  }

  /** The crop that the receiver of a handover gets. This one does not change. */
  arriveIn(
    { on, receiverId, bedId, lotVariety, replanting }: CropHandover,
    actingUser: string,
    at: Date
  ): PlantInstance {
    this.assertStillGrowing('handed over');
    const { plantId, sownAt, germinatedAt, growthStatus } = this.props;
    const position = replanting ? replanting.position : this.props.position;
    const variety = this.props.variety ?? lotVariety;

    return new PlantInstance({
      id: randomPlantInstanceId(),
      userId: receiverId,
      bedId,
      plantId,
      sownAt,
      ...(germinatedAt !== undefined && { germinatedAt }),
      ...(variety !== undefined && { variety }),
      ...(position !== undefined && { position }),
      growthStatus: replanting
        ? growthStatusAfterTransplant(growthStatus, replanting.bedType)
        : growthStatus,
      arrival: Arrival.create({
        arrivedAt: on,
        sownAtEstimated: this.isSowingDayEstimated()
      }),
      instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
      metadata: Metadata.create(actingUser, at),
      version: 0
    });
  }

  isSowingDayEstimated(): boolean {
    const { boughtSeedling, arrival } = this.props;

    return (boughtSeedling ?? arrival)?.sownAtEstimated === true;
  }

  /** `field` is the one of the request that holds the day. */
  assertInCurrentBedOn(day: CalendarDate, field: string): void {
    if (day.isBefore(this.currentBedEntryDay())) {
      throw new InvalidArgumentException(
        'A crop cannot end before the day it entered its bed',
        { [field]: 'must not be earlier than the day the crop entered its bed' }
      );
    }
  }

  private close(
    ending: PlantInstanceMutationChanges & { endReason: CropEndReason },
    actingUser: string,
    at: Date
  ): void {
    this.commit(
      {
        instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
        removedAt: at,
        ...ending
      },
      actingUser,
      at
    );
    this.record(
      new PlantInstanceRemoved(
        {
          plantInstanceId: this.id,
          ownerId: this.props.userId,
          bedId: this.props.bedId,
          reason: ending.endReason,
          removedAt: at.toISOString(),
          removedBy: actingUser
        },
        at
      )
    );
  }

  // A seed that sprouted, or a seedling already moved, plainly germinated.
  private assertCanEndAs({ reason }: CropEnding): void {
    if (reason !== CropEndReason.NOT_GERMINATED) return;

    if (this.props.germinatedAt !== undefined || this.history().length > 0) {
      throw new InvalidArgumentException(
        'A crop that sprouted or was transplanted cannot end as not germinated',
        { reason: 'not_germinated needs no germinatedAt and no transplant' }
      );
    }
  }

  syncVersion(outcome: WriteOutcome): void {
    this.props = Object.freeze({
      ...this.props,
      version: versionAfter(this.props.version, outcome)
    });
  }

  toPrimitives(): PlantInstancePrimitives {
    const result: PlantInstancePrimitives = {
      id: this.props.id,
      userId: this.props.userId,
      bedId: this.props.bedId,
      plantId: this.props.plantId,
      growthStatus: this.props.growthStatus,
      instanceStatus: this.props.instanceStatus,
      sownAt: this.props.sownAt.toString(),
      ...this.entryPrimitives(),
      ...this.seedSourcePrimitives(),
      metadata: this.props.metadata.toPrimitives(),
      version: this.props.version
    };

    if (this.props.position !== undefined) {
      result.position = this.props.position.toPrimitives();
    }

    const history = this.history();
    if (history.length > 0) {
      result.transplants = history.map((entry) => entry.toPrimitives());
      result.transplantedAt = this.transplantedAt?.toString();
    }

    if (this.props.removedAt !== undefined) {
      result.removedAt = this.props.removedAt.toISOString();
    }

    if (this.props.endReason !== undefined) {
      result.endReason = this.props.endReason;
    }

    if (this.props.endedAt !== undefined) {
      result.endedAt = this.props.endedAt.toString();
    }

    if (this.props.variety !== undefined) {
      result.variety = this.props.variety;
    }

    if (this.props.notes !== undefined) {
      result.notes = this.props.notes;
    }

    return result;
  }

  private entryPrimitives(): Pick<
    PlantInstancePrimitives,
    'boughtSeedling' | 'arrival'
  > {
    const { boughtSeedling, arrival } = this.props;

    return {
      ...(boughtSeedling !== undefined && {
        boughtSeedling: boughtSeedling.toPrimitives()
      }),
      ...(arrival !== undefined && { arrival: arrival.toPrimitives() })
    };
  }

  private seedSourcePrimitives(): Pick<
    PlantInstancePrimitives,
    'sownHere' | 'seedLotId' | 'holeId' | 'germinatedAt'
  > {
    const { sownHere, seedLotId, holeId, germinatedAt } = this.props;

    return {
      ...(sownHere !== undefined && { sownHere }),
      ...(seedLotId !== undefined && { seedLotId }),
      ...(holeId !== undefined && { holeId }),
      ...(germinatedAt !== undefined && {
        germinatedAt: germinatedAt.toString()
      })
    };
  }

  sowCopyIn(
    target: {
      id: string;
      bedId: string;
      bedType?: BedType | undefined;
      seedLotId?: SeedLotId | undefined;
      holeId?: HoleId | undefined;
      sownHere?: boolean | undefined;
    },
    sownAt: CalendarDate,
    actor: string,
    at: Date
  ): PlantInstance {
    return new PlantInstance({
      id: createPlantInstanceId(target.id),
      userId: this.props.userId,
      bedId: createBedId(target.bedId),
      plantId: this.props.plantId,
      ...(this.props.position !== undefined && {
        position: this.props.position
      }),
      ...(target.seedLotId !== undefined && { seedLotId: target.seedLotId }),
      ...(target.holeId !== undefined && { holeId: target.holeId }),
      ...(target.sownHere && this.props.sownHere && { sownHere: true }),
      growthStatus: defaultGrowthStatusFor(target.bedType),
      instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
      sownAt,
      metadata: Metadata.create(actor, at),
      version: 0
    });
  }

  static create(props: PlantInstanceProps): PlantInstance {
    return new PlantInstance(props);
  }

  static fromPrimitives(p: PlantInstancePrimitives): PlantInstance {
    const transplants = PlantInstance.parseTransplants(p);

    return new PlantInstance({
      id: createPlantInstanceId(p.id),
      userId: createUserId(p.userId),
      bedId: createBedId(p.bedId),
      plantId: createPlantId(p.plantId),
      position: p.position ? Coordinates.fromPrimitives(p.position) : undefined,
      growthStatus: p.growthStatus,
      instanceStatus: p.instanceStatus,
      sownAt: CalendarDate.parse(p.sownAt, 'sownAt'),
      ...(p.boughtSeedling !== undefined && {
        boughtSeedling: BoughtSeedling.fromPrimitives(p.boughtSeedling)
      }),
      ...(p.arrival !== undefined && {
        arrival: Arrival.fromPrimitives(p.arrival)
      }),
      ...seedSourceProps(p),
      ...(transplants.length > 0 && { transplants }),
      ...(p.removedAt !== undefined && { removedAt: new Date(p.removedAt) }),
      ...(p.endReason !== undefined && { endReason: p.endReason }),
      ...(p.endedAt !== undefined && {
        endedAt: CalendarDate.parse(p.endedAt, 'endedAt')
      }),
      ...(p.variety !== undefined && { variety: p.variety }),
      ...(p.notes !== undefined && { notes: p.notes }),
      metadata: Metadata.fromPrimitives(p.metadata),
      version: p.version
    });
  }

  private static parseTransplants({
    transplantedAt,
    transplants = []
  }: StoredTransplants): TransplantRecord[] {
    const records = transplants.map((entry) =>
      TransplantRecord.fromPrimitives(entry)
    );
    const latestDay = records.at(-1)?.transplantedAt.toString();

    if (transplantedAt !== undefined && transplantedAt !== latestDay) {
      throw new InvalidArgumentException(
        'Invalid PlantInstance: transplantedAt must be the day of the latest transplant',
        { transplantedAt: 'must match the latest transplant' }
      );
    }

    return records;
  }

  private standsFinished(): boolean {
    return (
      this.props.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE &&
      isTerminalGrowthStatus(this.props.growthStatus)
    );
  }

  private history(): readonly TransplantRecord[] {
    return this.props.transplants ?? [];
  }

  private latestTransplant(): TransplantRecord | undefined {
    return this.history().at(-1);
  }

  private firstBedDay(): CalendarDate {
    return bedEntryDayOf(this.firstBedDays());
  }

  private firstBedDays(): BedEntryDays<CalendarDate> {
    return {
      sownAt: this.props.sownAt,
      boughtSeedlingPlantedAt: this.props.boughtSeedling?.plantedAt,
      arrivedAt: this.props.arrival?.arrivedAt
    };
  }

  private leftStays(residences: readonly CropResidence[]): EndedStay[] {
    return residences
      .slice(0, -1)
      .map((residence, index) =>
        this.transplantedStay(residence, residences[index + 1] ?? residence)
      );
  }

  private transplantedStay(
    residence: CropResidence,
    next: CropResidence
  ): EndedStay {
    return {
      bedId: residence.bedId,
      enteredAt: residence.from,
      endedAt: next.from,
      lastDay: next.from,
      endReason: isPresenceEnd(this.props.endReason)
        ? this.props.endReason
        : TRANSPLANTED
    };
  }

  private lastStay(residence: CropResidence, removedAt: Date): EndedStay {
    const { endReason, endedAt, position } = this.props;

    return {
      bedId: residence.bedId,
      enteredAt: residence.from,
      lastDay: endedAt ?? CalendarDate.utcDayOf(removedAt),
      removedAt,
      ...(endedAt !== undefined && { endedAt }),
      ...(endReason !== undefined && { endReason }),
      ...(position !== undefined && { position })
    };
  }

  // A removal with no end day only says when it was written down. A gardener
  // ahead of UTC may have done it on a day UTC had not reached yet.
  private lastPossibleDay(): CalendarDate | undefined {
    const { endedAt, removedAt } = this.props;

    return (
      endedAt ??
      (removedAt === undefined
        ? undefined
        : CalendarDate.latestDayOnEarth(removedAt))
    );
  }

  private currentBedEntryDay(): CalendarDate {
    return bedEntryDayOf({
      ...this.firstBedDays(),
      transplantedAt: this.transplantedAt
    });
  }

  private endingChanges(
    ending: CropEnding,
    at: Date
  ): PlantInstanceMutationChanges {
    if (ending.reason === CropEndReason.THINNED) {
      const entryDay = this.currentBedEntryDay();
      const latestDayOnEarth = CalendarDate.latestDayOnEarth(at);
      if (latestDayOnEarth.isBefore(entryDay)) {
        throw new InvalidArgumentException(
          'A crop cannot end before its entry day has started',
          { endedAt: 'cannot end before entry day has started' }
        );
      }
      const utcDay = CalendarDate.utcDayOf(at);
      const defaultDay = utcDay.isBefore(entryDay) ? entryDay : utcDay;
      const endedAt = ending.on ?? defaultDay;
      this.assertEndDayWithinBounds(endedAt, at);

      return { endedAt };
    }

    if (isPresenceEnding(ending)) return {};

    const endedAt = ending.on ?? CalendarDate.utcDayOf(at);
    this.assertEndDayWithinBounds(endedAt, at);

    return {
      endedAt,
      growthStatus: finalGrowthStatusOf(ending.reason)
    };
  }

  private assertEndDayWithinBounds(endedAt: CalendarDate, at: Date): void {
    this.assertInCurrentBedOn(endedAt, 'endedAt');

    if (CalendarDate.latestDayOnEarth(at).isBefore(endedAt)) {
      throw new InvalidArgumentException('A crop cannot end in the future', {
        endedAt: 'must not be in the future'
      });
    }
  }

  private commit(
    changes: PlantInstanceMutationChanges,
    user: string,
    at: Date
  ): void {
    this.props = Object.freeze({
      ...this.props,
      ...changes,
      metadata: Metadata.update(this.props.metadata, user, at)
    });
  }

  private assertVariety(variety: string | undefined): void {
    if (variety !== undefined && (variety.length < 1 || variety.length > 100)) {
      throw new InvalidArgumentException(
        'Variety must be between 1 and 100 characters'
      );
    }
  }

  private assertNotes(notes: string | undefined): void {
    if (notes !== undefined && notes.length > 1000) {
      throw new InvalidArgumentException('Notes cannot exceed 1000 characters');
    }
  }

  private assertInvariants(props: PlantInstanceProps): void {
    this.assertLifecycleInvariants(props);
    this.assertEndingConsistent(props);
    this.assertCoordinatesInvariants(props.position);
    this.assertVariety(props.variety);
    this.assertNotes(props.notes);
    this.assertTransplantHistory(props);
    assertSeedSourceFits(props);
    assertGerminatedNotBeforeSowing(props.germinatedAt, props.sownAt);
  }

  private assertTransplantHistory(props: PlantInstanceProps): void {
    const history = props.transplants ?? [];

    this.assertDayOrder(props, history);
    this.assertTransplantsInDayOrder(history);
    this.assertTransplantsChained(history);
    this.assertHistoryEndsInBed(history, props.bedId);
  }

  private assertDayOrder(
    { sownAt, boughtSeedling, arrival }: SowingDays,
    history: readonly TransplantRecord[]
  ): void {
    this.assertSownNotAfterFirstTransplant(sownAt, history);
    if (arrival !== undefined) {
      this.assertArrivalInDayOrder(sownAt, arrival, history);
    }

    if (boughtSeedling === undefined) return;

    this.assertSownNotAfterPlanting(sownAt, boughtSeedling.plantedAt);
    this.assertPlantedNotAfterFirstTransplant(
      boughtSeedling.plantedAt,
      history
    );
  }

  private assertArrivalInDayOrder(
    sownAt: CalendarDate,
    { arrivedAt }: Arrival,
    history: readonly TransplantRecord[]
  ): void {
    if (arrivedAt.isBefore(sownAt)) {
      throw new InvalidArgumentException(
        'A crop cannot be sown after it arrived',
        { sownAt: 'must not be later than the arrival day' }
      );
    }

    if (history[0]?.transplantedAt.isBefore(arrivedAt)) {
      throw new InvalidArgumentException(
        'A crop cannot be transplanted before it arrived',
        { 'arrival.arrivedAt': 'must not be later than the first transplant' }
      );
    }
  }

  private assertSownNotAfterPlanting(
    sownAt: CalendarDate,
    plantedAt: CalendarDate
  ): void {
    if (plantedAt.isBefore(sownAt)) {
      throw new InvalidArgumentException(
        'A bought seedling cannot be sown after it is planted',
        { sownAt: 'must not be later than the planting day' }
      );
    }
  }

  private assertPlantedNotAfterFirstTransplant(
    plantedAt: CalendarDate,
    history: readonly TransplantRecord[]
  ): void {
    if (history[0]?.transplantedAt.isBefore(plantedAt)) {
      throw new InvalidArgumentException(
        'A bought seedling cannot be transplanted before it is planted',
        {
          'boughtSeedling.plantedAt':
            'must not be later than the first transplant'
        }
      );
    }
  }

  private assertSownNotAfterFirstTransplant(
    sownAt: CalendarDate,
    history: readonly TransplantRecord[]
  ): void {
    if (history[0]?.transplantedAt.isBefore(sownAt)) {
      throw new InvalidArgumentException(
        'A crop cannot be transplanted before it is sown',
        { sownAt: 'must not be later than the first transplant' }
      );
    }
  }

  private assertTransplantsInDayOrder(
    history: readonly TransplantRecord[]
  ): void {
    const outOfOrder = history.some((entry, index) =>
      entry.transplantedAt.isBefore(
        history[index - 1]?.transplantedAt ?? entry.transplantedAt
      )
    );

    if (outOfOrder) {
      throw new InvalidArgumentException(
        'Invalid PlantInstance: transplants must be in day order'
      );
    }
  }

  private assertTransplantsChained(history: readonly TransplantRecord[]): void {
    const broken = history.some(
      (entry, index) =>
        index > 0 && history[index - 1]?.toBedId !== entry.fromBedId
    );

    if (broken) {
      throw new InvalidArgumentException(
        'Invalid PlantInstance: each transplant must start in the bed the previous one ended in'
      );
    }
  }

  private assertHistoryEndsInBed(
    history: readonly TransplantRecord[],
    bedId: BedId
  ): void {
    const latest = history.at(-1);

    if (latest !== undefined && latest.toBedId !== bedId) {
      throw new InvalidArgumentException(
        'Invalid PlantInstance: the latest transplant must end in the crop bed'
      );
    }
  }

  private assertActive(message: string): void {
    if (this.props.instanceStatus === PlantInstanceLifecycleStatus.REMOVED) {
      throw new DomainConflictException(message);
    }
  }

  private assertLeavesCurrentBed(from: CropSite): void {
    if (from.bedId !== this.props.bedId) {
      throw new InvalidArgumentException(
        'A transplant must start in the crop current bed'
      );
    }
  }

  private assertTargetIsAnotherBed(to: CropSite): void {
    if (to.bedId === this.props.bedId) {
      throw new InvalidArgumentException(
        'A crop cannot be transplanted to the bed it is already in',
        { bedId: 'must differ from the crop current bed' }
      );
    }
  }

  private assertStillGrowing(action: 'transplanted' | 'handed over'): void {
    if (isTerminalGrowthStatus(this.props.growthStatus)) {
      throw new DomainConflictException(
        `A ${this.props.growthStatus} crop cannot be ${action}`
      );
    }
  }

  private assertTransplantNotBeforeFirstBedDay(on: CalendarDate): void {
    if (on.isBefore(this.firstBedDay())) {
      const { message, detail } = this.firstBedDayBound();

      throw new InvalidArgumentException(message, { transplantedAt: detail });
    }
  }

  private firstBedDayBound(): { message: string; detail: string } {
    if (this.props.arrival !== undefined) {
      return {
        message: 'A crop cannot be transplanted before its arrival',
        detail: 'must not be earlier than the arrival day'
      };
    }

    return this.props.boughtSeedling === undefined
      ? {
          message: 'A crop cannot be transplanted before it is sown',
          detail: 'must not be earlier than sownAt'
        }
      : {
          message:
            'A bought seedling cannot be transplanted before it is planted',
          detail: 'must not be earlier than the planting day'
        };
  }

  private assertTransplantNotBeforeLatest(on: CalendarDate): void {
    const latest = this.latestTransplant()?.transplantedAt;

    if (latest !== undefined && on.isBefore(latest)) {
      throw new InvalidArgumentException(
        'A crop cannot be transplanted before its latest transplant',
        { transplantedAt: 'must not be earlier than the latest transplant' }
      );
    }
  }

  private assertLifecycleInvariants(props: PlantInstanceProps): void {
    if (
      props.removedAt !== undefined &&
      props.instanceStatus !== PlantInstanceLifecycleStatus.REMOVED
    ) {
      throw new InvalidArgumentException(
        'Invalid PlantInstance: removedAt only allowed when instanceStatus is REMOVED'
      );
    }

    if (
      props.instanceStatus === PlantInstanceLifecycleStatus.REMOVED &&
      props.removedAt === undefined
    ) {
      throw new InvalidArgumentException(
        'Invalid PlantInstance: removedAt is required when instanceStatus is REMOVED'
      );
    }
  }

  private assertEndingConsistent({
    endReason,
    endedAt,
    instanceStatus,
    growthStatus
  }: PlantInstanceProps): void {
    if (
      endReason !== undefined &&
      instanceStatus !== PlantInstanceLifecycleStatus.REMOVED
    ) {
      throw new InvalidArgumentException(
        'Invalid PlantInstance: endReason only allowed when instanceStatus is REMOVED'
      );
    }

    if (endReason === CropEndReason.THINNED) return;

    if (endReason === undefined || isPresenceEnd(endReason)) {
      this.assertNoEndDay(endedAt);
      return;
    }

    if (endReason === CropEndReason.HANDED_OVER) {
      this.assertHandedOverWhileGrowing(growthStatus, endedAt);
      return;
    }

    if (
      endedAt === undefined ||
      growthStatus !== finalGrowthStatusOf(endReason)
    ) {
      throw new InvalidArgumentException(
        `Invalid PlantInstance: a ${endReason} crop needs an end day and the ${endReason} growth status`
      );
    }
  }

  private assertHandedOverWhileGrowing(
    growthStatus: CropGrowthStatus,
    endedAt: CalendarDate | undefined
  ): void {
    if (endedAt === undefined || isTerminalGrowthStatus(growthStatus)) {
      throw new InvalidArgumentException(
        'Invalid PlantInstance: a crop is handed over on a day and while it grows'
      );
    }
  }

  private assertNoEndDay(endedAt: CalendarDate | undefined): void {
    if (endedAt !== undefined) {
      throw new InvalidArgumentException(
        'Invalid PlantInstance: endedAt only allowed for a harvested, dead, thinned or handed over crop'
      );
    }
  }

  private assertCoordinatesInvariants(position: Coordinates | undefined): void {
    if (position !== undefined && (position.x < 0 || position.y < 0)) {
      throw new InvalidArgumentException(
        'PlantInstance coordinates must be non-negative'
      );
    }
  }
}
