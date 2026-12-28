import { hasStateChanged } from '../../../../../shared/domain/diff/hasStateChanged.js';
import { patchField } from '../../../../../shared/domain/utils/patchField.js';
import type { UserId } from '../../../../Auth/domain/UserId.js';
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
import { PositiveNumber } from '../../../../shared/domain/valueObject/PositiveNumber.js';
import { canvasConflicts } from '../../../Locations/domain/services/canvasConflicts.js';
import type {
  Figure,
  ShapeOutline
} from '../../../shared/domain/spatial/Figure.js';
import { createBedId, randomBedId, type BedId } from '../BedId.js';
import { BedName } from '../BedName.js';
import { BedDeleted } from '../events/index.js';
import { BedFootprint } from '../services/spatial/BedFootprint.js';
import {
  type BedClassification,
  pickBedClassification
} from '../valueObjects/BedClassification.js';
import {
  assertBedEnvironment,
  type BedEnvironment
} from '../valueObjects/BedEnvironment.js';
import { BedRotation } from '../valueObjects/BedRotation.js';
import {
  assertBedShape,
  assertShapeFitsSize,
  type BedShape
} from '../valueObjects/BedShape.js';
import { assertBedType, type BedType } from '../valueObjects/BedType.js';
import type { BedClassificationChanges } from './types/BedClassificationChanges.js';
import type { BedCopySpec } from './types/BedCopySpec.js';
import type { BedGeographicSnapshot } from './types/BedGeographicSnapshot.js';
import type { BedGeometryChanges } from './types/BedGeometryChanges.js';
import type { BedHandover } from './types/BedHandover.js';
import type { BedPosition } from './types/BedPosition.js';
import type { BedProps } from './types/BedProps.js';

type BedState = BedProps & { version: number };

const assertClassification = ({
  environment,
  bedType
}: BedClassification): void => {
  if (environment !== undefined) assertBedEnvironment(environment);
  if (bedType !== undefined) assertBedType(bedType);
};

export class Bed extends AggregateRoot<BedId> {
  private props: Readonly<BedState>;

  constructor(props: BedProps) {
    super(props.id);
    assertClassification(props);
    const shape = assertBedShape(props.shape);
    assertShapeFitsSize(shape, props.width.value, props.height.value);

    this.props = Object.freeze({
      ...props,
      shape,
      version: props.version ?? 0
    });
  }

  get name(): BedName {
    return this.props.name;
  }

  get position(): BedPosition | undefined {
    return this.props.position;
  }

  get rotation(): number | undefined {
    return this.props.rotation;
  }

  get netOrientation(): number | undefined {
    return this.props.netOrientation;
  }

  get environment(): BedEnvironment | undefined {
    return this.props.environment;
  }

  get bedType(): BedType | undefined {
    return this.props.bedType;
  }

  isSeedbed(): boolean {
    return this.props.bedType === 'seedbed';
  }

  get width(): PositiveNumber {
    return this.props.width;
  }

  get height(): PositiveNumber {
    return this.props.height;
  }

  get depth(): PositiveNumber {
    return this.props.depth;
  }

  get shape(): BedShape {
    return this.props.shape;
  }

  get outline(): ShapeOutline {
    return BedFootprint.outline(
      this.props.shape,
      this.props.width.value,
      this.props.height.value
    );
  }

  footprintAt(position: BedPosition, rotation: number): Figure {
    return BedFootprint.onCanvas(
      this.props.shape,
      this.props.width.value,
      this.props.height.value,
      position,
      rotation
    );
  }

  get latitude(): number | undefined {
    return this.props.latitude;
  }

  get longitude(): number | undefined {
    return this.props.longitude;
  }

  get metadata(): Metadata {
    return this.props.metadata;
  }

  get isDeleted(): boolean {
    return this.props.deleted;
  }

  get deletedAt(): Date | undefined {
    return this.props.deletedAt;
  }

  get userId(): UserId {
    return this.props.userId;
  }

  get locationId(): string | null {
    return this.props.locationId ?? null;
  }

  get version(): number {
    return this.props.version;
  }

  syncVersion(outcome: WriteOutcome): void {
    this.props = Object.freeze({
      ...this.props,
      version: versionAfter(this.props.version, outcome)
    });
  }

  rename(name: string, user: string, at: Date = new Date()): void {
    if (this.isDeleted) {
      throw new DomainConflictException('Cannot rename a deleted bed');
    }
    const next = new BedName(name);

    if (!hasStateChanged({ name: this.props.name.value }, { name: next.value }))
      return;

    this.commit({ name: next }, user, at);
  }

  reshape(
    changes: BedGeometryChanges,
    user: string,
    at: Date = new Date()
  ): void {
    if (this.isDeleted) {
      throw new DomainConflictException('Cannot reshape a deleted bed');
    }

    const shape =
      changes.shape !== undefined
        ? assertBedShape(changes.shape)
        : this.props.shape;
    const width =
      changes.width !== undefined
        ? this.buildDimension(changes.width, 'width')
        : this.props.width;
    const height =
      changes.height !== undefined
        ? this.buildDimension(changes.height, 'height')
        : this.props.height;
    const depth =
      changes.depth !== undefined
        ? this.buildDimension(changes.depth, 'depth')
        : this.props.depth;

    assertShapeFitsSize(shape, width.value, height.value);

    const before = {
      shape: this.props.shape.kind,
      width: this.props.width.value,
      height: this.props.height.value,
      depth: this.props.depth.value
    };
    const after = {
      shape: shape.kind,
      width: width.value,
      height: height.value,
      depth: depth.value
    };

    if (!hasStateChanged(before, after)) return;

    this.commit(
      { shape, width, height, depth, ...this.circleRotationReset(shape) },
      user,
      at
    );
  }

  reclassify(
    changes: BedClassificationChanges,
    user: string,
    at: Date = new Date()
  ): void {
    if (this.isDeleted) {
      throw new DomainConflictException('Cannot reclassify a deleted bed');
    }

    const next = pickBedClassification({
      environment: patchField(changes.environment, this.props.environment),
      bedType: patchField(changes.bedType, this.props.bedType)
    });
    assertClassification(next);

    const current = pickBedClassification(this.props);
    if (!hasStateChanged(current, next)) return;

    const nextProps: BedState = {
      ...this.props,
      metadata: Metadata.update(this.props.metadata, user, at)
    };

    delete nextProps.environment;
    delete nextProps.bedType;

    this.props = Object.freeze({ ...nextProps, ...next });
  }

  enterGreenhouse(actor: string, at: Date): void {
    if (this.isDeleted) {
      throw new DomainConflictException('Cannot reclassify a deleted bed');
    }
    if (this.props.environment === 'greenhouse') return;

    this.commit({ environment: 'greenhouse' }, actor, at);
  }

  leaveGreenhouse(actor: string, at: Date): void {
    if (this.isDeleted) {
      throw new DomainConflictException('Cannot reclassify a deleted bed');
    }
    if (this.props.environment !== 'greenhouse') return;

    this.commit({ environment: 'outdoor' }, actor, at);
  }

  /**
   * Sets/replaces the geographic coordinates snapshot (`geo`) or clears it (`null`),
   * mirroring `rename`/`reshape`. No-op when the resolved snapshot does not change.
   */
  applyLocationSnapshot(
    geo: BedGeographicSnapshot | null,
    user: string,
    at: Date = new Date()
  ): void {
    if (this.isDeleted) {
      throw new DomainConflictException(
        'Cannot change the location snapshot of a deleted bed'
      );
    }

    const before = {
      latitude: this.props.latitude,
      longitude: this.props.longitude
    };
    const after: Partial<BedGeographicSnapshot> = geo ?? {};

    if (!hasStateChanged(before, after)) return;

    const nextProps: BedState = {
      ...this.props,
      metadata: Metadata.update(this.props.metadata, user, at)
    };

    delete nextProps.latitude;
    delete nextProps.longitude;

    if (after.latitude !== undefined) nextProps.latitude = after.latitude;
    if (after.longitude !== undefined) nextProps.longitude = after.longitude;

    this.props = Object.freeze(nextProps);
  }

  private applyRelocationProps(
    locationId: string,
    geo: BedGeographicSnapshot | null,
    user: string,
    at: Date
  ): BedState {
    const nextProps: BedState = {
      ...this.props,
      locationId,
      metadata: Metadata.update(this.props.metadata, user, at)
    };

    delete nextProps.latitude;
    delete nextProps.longitude;

    if (geo?.latitude !== undefined) nextProps.latitude = geo.latitude;
    if (geo?.longitude !== undefined) nextProps.longitude = geo.longitude;

    return nextProps;
  }

  private assertCanRelocateTo(targetLocationId: string): void {
    if (!this.props.locationId || this.props.locationId === targetLocationId) {
      return;
    }

    this.assertMobile();
  }

  private assertMobile(): void {
    const { bedType } = this.props;
    if (bedType === 'container' || bedType === 'seedbed') return;

    throw canvasConflicts.immovableBedType({
      bedId: this.id,
      ...(bedType !== undefined && { bedType })
    });
  }

  /**
   * Relocates the bed to another location and updates the geographic coordinates snapshot atomically.
   */
  relocate(
    locationId: string,
    geo: BedGeographicSnapshot | null,
    user: string,
    at: Date = new Date()
  ): void {
    if (this.isDeleted) {
      throw new DomainConflictException('Cannot relocate a deleted bed');
    }

    this.assertCanRelocateTo(locationId);

    if (
      this.props.locationId &&
      this.props.locationId !== locationId &&
      this.props.environment === 'greenhouse'
    ) {
      this.leaveGreenhouse(user, at);
    }

    const before = {
      locationId: this.props.locationId ?? null,
      latitude: this.props.latitude,
      longitude: this.props.longitude
    };
    const after = {
      locationId,
      latitude: geo?.latitude,
      longitude: geo?.longitude
    };

    if (!hasStateChanged(before, after)) return;

    this.props = Object.freeze(
      this.applyRelocationProps(locationId, geo, user, at)
    );
  }

  markAsDeleted(user: string, at: Date = new Date()): void {
    if (this.isDeleted) {
      throw new DomainConflictException('Bed is already deleted');
    }

    this.commit({ deleted: true, deletedAt: at }, user, at);

    this.record(
      new BedDeleted({
        bedId: this.id,
        ownerId: this.props.userId,
        deletedBy: user,
        occurredAt: at.toISOString()
      })
    );
  }

  static create(props: BedProps): Bed {
    return new Bed(props);
  }

  copyAs(
    spec: BedCopySpec,
    geographicSnapshot: BedGeographicSnapshot | null | undefined,
    canvasNorthAngle: number | undefined,
    actor: string,
    at: Date
  ): Bed {
    if (this.isDeleted) {
      throw new DomainConflictException('Cannot copy a deleted bed');
    }

    const copy = new Bed({
      id: createBedId(spec.id),
      userId: this.props.userId,
      ...(this.props.locationId && { locationId: this.props.locationId }),
      name: new BedName(spec.name),
      width: this.props.width,
      height: this.props.height,
      depth: this.props.depth,
      shape: this.props.shape,
      ...(geographicSnapshot?.latitude !== undefined && {
        latitude: geographicSnapshot.latitude
      }),
      ...(geographicSnapshot?.longitude !== undefined && {
        longitude: geographicSnapshot.longitude
      }),
      ...(this.props.environment !== undefined && {
        environment: this.props.environment
      }),
      ...(this.props.bedType !== undefined && {
        bedType: this.props.bedType
      }),
      metadata: Metadata.create(actor, at),
      deleted: false,
      version: 0
    });

    copy.place(spec.position, this.rotation ?? 0, canvasNorthAngle, actor, at);

    return copy;
  }

  /** The bed that the receiver of a handover gets. This one does not change. */
  handOverTo(
    { receiverId, locationId, geo }: BedHandover,
    actor: string,
    at: Date
  ): Bed {
    if (this.isDeleted) {
      throw new DomainConflictException('Cannot hand over a deleted bed');
    }
    this.assertMobile();
    const { name, width, height, depth, shape, environment, bedType } =
      this.props;

    return new Bed({
      id: randomBedId(),
      userId: receiverId,
      locationId,
      name,
      width,
      height,
      depth,
      shape,
      ...geo,
      ...pickBedClassification({
        environment: environment === 'greenhouse' ? 'outdoor' : environment,
        bedType
      }),
      metadata: Metadata.create(actor, at),
      deleted: false,
      version: 0
    });
  }

  place(
    position: BedPosition,
    bedRotation: number,
    canvasNorthAngle: number | undefined,
    actor: string,
    at: Date
  ): void {
    if (this.props.deleted) {
      throw new DomainConflictException('Cannot modify deleted bed');
    }

    if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
      throw new InvalidArgumentException(
        'Bed position coordinates must be finite numbers'
      );
    }

    const validated = new BedRotation(bedRotation).value;
    const rotation = this.effectiveRotation(validated);

    let netOrientation = rotation;
    if (canvasNorthAngle !== undefined) {
      netOrientation = (canvasNorthAngle + rotation) % 360;
    }

    this.commit(
      {
        position,
        rotation,
        netOrientation
      },
      actor,
      at
    );
  }

  unplace(actor: string, at: Date): void {
    if (this.props.deleted) {
      throw new DomainConflictException('Cannot modify deleted bed');
    }
    this.commit(
      {
        position: undefined,
        rotation: undefined,
        netOrientation: undefined
      },
      actor,
      at
    );
  }

  private commit(changes: Partial<BedProps>, user: string, at: Date): void {
    this.props = Object.freeze({
      ...this.props,
      ...changes,
      metadata: Metadata.update(this.props.metadata, user, at)
    });
  }

  private effectiveRotation(requested: number): number {
    return this.props.shape.kind === 'circle' ? 0 : requested;
  }

  private circleRotationReset(
    shape: BedShape
  ): Pick<BedProps, 'rotation' | 'netOrientation'> {
    const { rotation, netOrientation } = this.props;
    if (shape.kind !== 'circle' || !rotation) return {};

    return {
      rotation: 0,
      netOrientation: ((netOrientation ?? rotation) - rotation + 360) % 360
    };
  }

  private buildDimension(value: number, field: string): PositiveNumber {
    try {
      return PositiveNumber.create(value);
    } catch {
      throw new InvalidArgumentException(
        `Bed.${field} must be a positive number`
      );
    }
  }
}
