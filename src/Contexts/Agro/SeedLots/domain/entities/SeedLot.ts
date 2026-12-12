import { hasStateChanged } from '../../../../../shared/domain/diff/hasStateChanged.js';
import { patchField } from '../../../../../shared/domain/utils/patchField.js';
import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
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
import { createPlantId, type PlantId } from '../../../Plants/domain/PlantId.js';
import { createSeedLotId, type SeedLotId } from '../SeedLotId.js';
import {
  isSeedLotOrigin,
  type SeedLotChanges,
  type SeedLotOrigin,
  type SeedLotPrimitives,
  type SeedLotProps,
  type SeedLotStatus
} from './types/index.js';

type SeedLotState = SeedLotProps & { status: SeedLotStatus; version: number };

type SeedLotDetails = Pick<
  SeedLotProps,
  | 'variety'
  | 'origin'
  | 'supplier'
  | 'purchasedAt'
  | 'harvestedAt'
  | 'expiresAt'
  | 'season'
  | 'notes'
>;

type TextRule = { field: string; min: number; max: number };

const VARIETY: TextRule = { field: 'variety', min: 1, max: 100 };
const SUPPLIER: TextRule = { field: 'supplier', min: 1, max: 100 };
const SEASON: TextRule = { field: 'season', min: 1, max: 50 };
const NOTES: TextRule = { field: 'notes', min: 0, max: 1000 };

const lengthDetail = ({ min, max }: TextRule): string =>
  min === 0
    ? `must not exceed ${max} characters`
    : `must be between ${min} and ${max} characters`;

const checkedText = (
  value: string | undefined,
  rule: TextRule
): string | undefined => {
  if (value === undefined) return undefined;

  const trimmed = value.trim();

  if (trimmed.length < rule.min || trimmed.length > rule.max) {
    throw new InvalidArgumentException(
      `SeedLot ${rule.field} ${lengthDetail(rule)}`,
      { [rule.field]: lengthDetail(rule) }
    );
  }

  return trimmed;
};

const checkedOrigin = (origin: string): SeedLotOrigin => {
  if (!isSeedLotOrigin(origin)) {
    throw new InvalidArgumentException('SeedLot origin is not supported', {
      origin: 'must be purchased, own or exchange'
    });
  }

  return origin;
};

const checkedDetails = (details: SeedLotDetails): SeedLotDetails => ({
  variety: checkedText(details.variety, VARIETY),
  origin: checkedOrigin(details.origin),
  supplier: checkedText(details.supplier, SUPPLIER),
  purchasedAt: details.purchasedAt,
  harvestedAt: details.harvestedAt,
  expiresAt: details.expiresAt,
  season: checkedText(details.season, SEASON),
  notes: checkedText(details.notes, NOTES)
});

const detailsSnapshot = (
  details: SeedLotDetails
): Record<string, string | undefined> => ({
  variety: details.variety,
  origin: details.origin,
  supplier: details.supplier,
  purchasedAt: details.purchasedAt?.toString(),
  harvestedAt: details.harvestedAt?.toString(),
  expiresAt: details.expiresAt?.toString(),
  season: details.season,
  notes: details.notes
});

const parsedDay = (
  value: string | undefined,
  field: string
): CalendarDate | undefined =>
  value === undefined ? undefined : CalendarDate.parse(value, field);

/**
 * A gardener's private record of one seed packet or harvest of a plant. It
 * never carries a quantity: seeds in a packet cannot be counted. `plantId`
 * never changes, so every crop sown from the lot stays of the same plant.
 */
export class SeedLot extends AggregateRoot<SeedLotId> {
  private props: Readonly<SeedLotState>;

  private constructor(props: SeedLotProps) {
    super(props.id);
    SeedLot.assertSoftDeleteConsistency(props);

    this.props = Object.freeze({
      ...props,
      ...checkedDetails(props),
      status: props.status ?? 'active',
      version: props.version ?? 0
    });
  }

  static create(props: SeedLotProps): SeedLot {
    return new SeedLot(props);
  }

  static fromPrimitives(primitives: SeedLotPrimitives): SeedLot {
    return new SeedLot({
      id: createSeedLotId(primitives.id),
      userId: createUserId(primitives.userId),
      plantId: createPlantId(primitives.plantId),
      variety: primitives.variety,
      origin: primitives.origin,
      supplier: primitives.supplier,
      purchasedAt: parsedDay(primitives.purchasedAt, 'purchasedAt'),
      harvestedAt: parsedDay(primitives.harvestedAt, 'harvestedAt'),
      expiresAt: parsedDay(primitives.expiresAt, 'expiresAt'),
      season: primitives.season,
      notes: primitives.notes,
      status: primitives.status,
      ...(primitives.deletedAt !== undefined && {
        deletedAt: new Date(primitives.deletedAt)
      }),
      metadata: Metadata.fromPrimitives(primitives.metadata),
      version: primitives.version
    });
  }

  get userId(): UserId {
    return this.props.userId;
  }

  get plantId(): PlantId {
    return this.props.plantId;
  }

  get origin(): SeedLotOrigin {
    return this.props.origin;
  }

  get status(): SeedLotStatus {
    return this.props.status;
  }

  get deletedAt(): Date | undefined {
    return this.props.deletedAt;
  }

  get metadata(): Metadata {
    return this.props.metadata;
  }

  get version(): number {
    return this.props.version;
  }

  isDeleted(): boolean {
    return this.props.status === 'deleted';
  }

  /** PATCH semantics: `undefined` keeps a field, `null` clears it. */
  updateDetails(changes: SeedLotChanges, actingUser: string, at: Date): void {
    this.assertActive();

    const after = checkedDetails({
      variety: patchField(changes.variety, this.props.variety),
      origin: changes.origin ?? this.props.origin,
      supplier: patchField(changes.supplier, this.props.supplier),
      purchasedAt: patchField(changes.purchasedAt, this.props.purchasedAt),
      harvestedAt: patchField(changes.harvestedAt, this.props.harvestedAt),
      expiresAt: patchField(changes.expiresAt, this.props.expiresAt),
      season: patchField(changes.season, this.props.season),
      notes: patchField(changes.notes, this.props.notes)
    });

    if (!hasStateChanged(detailsSnapshot(this.props), detailsSnapshot(after))) {
      return;
    }

    this.commit(after, actingUser, at);
  }

  markAsDeleted(actingUser: string, at: Date): void {
    if (this.isDeleted()) {
      throw new DomainConflictException('Seed lot is already deleted');
    }

    this.commit({ status: 'deleted', deletedAt: at }, actingUser, at);
  }

  syncVersion(outcome: WriteOutcome): void {
    this.props = Object.freeze({
      ...this.props,
      version: versionAfter(this.props.version, outcome)
    });
  }

  toPrimitives(): SeedLotPrimitives {
    const { props } = this;
    const details = detailsSnapshot(props);

    return {
      id: props.id,
      userId: props.userId,
      plantId: props.plantId,
      ...(details.variety !== undefined && { variety: details.variety }),
      origin: props.origin,
      ...(details.supplier !== undefined && { supplier: details.supplier }),
      ...(details.purchasedAt !== undefined && {
        purchasedAt: details.purchasedAt
      }),
      ...(details.harvestedAt !== undefined && {
        harvestedAt: details.harvestedAt
      }),
      ...(details.expiresAt !== undefined && { expiresAt: details.expiresAt }),
      ...(details.season !== undefined && { season: details.season }),
      ...(details.notes !== undefined && { notes: details.notes }),
      status: props.status,
      ...(props.deletedAt !== undefined && {
        deletedAt: props.deletedAt.toISOString()
      }),
      metadata: props.metadata.toPrimitives(),
      version: props.version
    };
  }

  private assertActive(): void {
    if (this.isDeleted()) {
      throw new DomainConflictException('Cannot change a deleted seed lot');
    }
  }

  private commit(
    changes: Partial<SeedLotState>,
    actingUser: string,
    at: Date
  ): void {
    this.props = Object.freeze({
      ...this.props,
      ...changes,
      metadata: Metadata.update(this.props.metadata, actingUser, at)
    });
  }

  private static assertSoftDeleteConsistency(props: SeedLotProps): void {
    const deleted = props.status === 'deleted';

    if (deleted !== (props.deletedAt !== undefined)) {
      throw new InvalidArgumentException(
        'Invalid SeedLot: deletedAt is set exactly when the lot is deleted'
      );
    }
  }
}
