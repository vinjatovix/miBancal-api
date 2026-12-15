import { hasStateChanged } from '../../../../../shared/domain/diff/hasStateChanged.js';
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
import { PositiveNumber } from '../../../../shared/domain/valueObject/PositiveNumber.js';
import type { ConvexPolygon } from '../../../shared/domain/spatial/Figure.js';
import { rectangleOnCanvas } from '../../../shared/domain/spatial/figureOnCanvas.js';
import type { Point2D } from '../../../shared/domain/spatial/types/Vector2DPrimitives.js';
import { createGreenhouseId, type GreenhouseId } from '../GreenhouseId.js';
import { GreenhouseName } from '../GreenhouseName.js';
import {
  assertGreenhouseShape,
  type GreenhouseShape
} from '../valueObjects/GreenhouseShape.js';
import type { GreenhouseSizeChanges } from './types/GreenhouseChanges.js';
import type { GreenhousePrimitives } from './types/GreenhousePrimitives.js';
import type { GreenhouseProps } from './types/GreenhouseProps.js';
import type { GreenhouseStatus } from './types/GreenhouseStatus.js';

type GreenhouseState = GreenhouseProps & {
  shape: GreenhouseShape;
  status: GreenhouseStatus;
  version: number;
};

const checkedPosition = ({ x, y }: Point2D): Point2D => {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new InvalidArgumentException(
      'Greenhouse position coordinates must be finite numbers'
    );
  }

  return { x, y };
};

const checkedRotation = (rotation: number): number => {
  if (!Number.isInteger(rotation)) {
    throw new InvalidArgumentException(
      'Greenhouse rotation must be an integer'
    );
  }

  return ((rotation % 360) + 360) % 360;
};

const checkedPlacement = (
  position: Point2D | undefined,
  rotation: number | undefined
): Pick<GreenhouseProps, 'position' | 'rotation'> =>
  position === undefined
    ? { position: undefined, rotation: undefined }
    : {
        position: checkedPosition(position),
        rotation: checkedRotation(rotation ?? 0)
      };

const canvasState = (
  state: GreenhousePrimitives
): Record<string, number | string | undefined> => ({
  x: state.position?.x,
  y: state.position?.y,
  rotation: state.rotation,
  width: state.width,
  height: state.height,
  shape: state.shape.kind
});

/**
 * A structure drawn on a location's canvas. Its location never changes, and it
 * contains every placed bed whose footprint lies wholly within its own.
 */
export class Greenhouse extends AggregateRoot<GreenhouseId> {
  private props: Readonly<GreenhouseState>;

  private constructor(props: GreenhouseProps) {
    super(props.id);
    Greenhouse.assertSoftDeleteConsistency(props);

    this.props = Object.freeze({
      ...props,
      ...checkedPlacement(props.position, props.rotation),
      shape: assertGreenhouseShape(props.shape),
      status: props.status ?? 'active',
      version: props.version ?? 0
    });
  }

  static create(props: GreenhouseProps): Greenhouse {
    return new Greenhouse(props);
  }

  static fromPrimitives(primitives: GreenhousePrimitives): Greenhouse {
    return new Greenhouse({
      id: createGreenhouseId(primitives.id),
      userId: createUserId(primitives.userId),
      locationId: primitives.locationId,
      name: new GreenhouseName(primitives.name),
      width: PositiveNumber.create(primitives.width),
      height: PositiveNumber.create(primitives.height),
      shape: primitives.shape,
      position: primitives.position,
      rotation: primitives.rotation,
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

  get locationId(): string {
    return this.props.locationId;
  }

  get name(): GreenhouseName {
    return this.props.name;
  }

  get width(): PositiveNumber {
    return this.props.width;
  }

  get height(): PositiveNumber {
    return this.props.height;
  }

  get shape(): GreenhouseShape {
    return this.props.shape;
  }

  get position(): Point2D | undefined {
    return this.props.position;
  }

  get rotation(): number {
    return this.props.rotation ?? 0;
  }

  get status(): GreenhouseStatus {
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

  rename(name: string, actor: string, at: Date): void {
    this.assertActive();
    const next = new GreenhouseName(name);

    if (next.equals(this.props.name)) return;

    this.commit({ name: next }, actor, at);
  }

  resize(changes: GreenhouseSizeChanges, actor: string, at: Date): void {
    this.assertActive();

    const width = PositiveNumber.create(changes.width ?? this.width.value);
    const height = PositiveNumber.create(changes.height ?? this.height.value);
    const shape = assertGreenhouseShape(changes.shape ?? this.shape);

    const unchanged =
      width.value === this.width.value &&
      height.value === this.height.value &&
      shape.kind === this.shape.kind;
    if (unchanged) return;

    this.commit({ width, height, shape }, actor, at);
  }

  place(position: Point2D, rotation: number, actor: string, at: Date): void {
    this.assertActive();
    const next = checkedPlacement(position, rotation);
    const current = this.props.position;

    const unchanged =
      current !== undefined &&
      !hasStateChanged(
        { x: current.x, y: current.y, rotation: this.rotation },
        { x: position.x, y: position.y, rotation: next.rotation }
      );
    if (unchanged) return;

    this.commit(next, actor, at);
  }

  unplace(actor: string, at: Date): void {
    this.assertActive();
    if (this.props.position === undefined) return;

    this.commit({ position: undefined, rotation: undefined }, actor, at);
  }

  markAsDeleted(actor: string, at: Date): void {
    if (this.isDeleted()) {
      throw new DomainConflictException('Greenhouse is already deleted');
    }

    this.commit({ status: 'deleted', deletedAt: at }, actor, at);
  }

  footprint(): ConvexPolygon | undefined {
    const { position } = this.props;

    return position === undefined
      ? undefined
      : this.footprintAt(position, this.rotation);
  }

  footprintAt(position: Point2D, rotation: number): ConvexPolygon {
    return rectangleOnCanvas(
      this.width.value,
      this.height.value,
      position,
      rotation
    );
  }

  /** Whether the change since `before` moved or resized it on the canvas. */
  touchesCanvas(before: GreenhousePrimitives): boolean {
    const placed =
      before.position !== undefined || this.props.position !== undefined;

    return (
      placed &&
      hasStateChanged(canvasState(before), canvasState(this.toPrimitives()))
    );
  }

  syncVersion(outcome: WriteOutcome): void {
    this.props = Object.freeze({
      ...this.props,
      version: versionAfter(this.props.version, outcome)
    });
  }

  toPrimitives(): GreenhousePrimitives {
    const { props } = this;

    return {
      id: props.id,
      userId: props.userId,
      locationId: props.locationId,
      name: props.name.value,
      width: props.width.value,
      height: props.height.value,
      shape: props.shape,
      ...(props.position !== undefined && {
        position: props.position,
        rotation: this.rotation
      }),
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
      throw new DomainConflictException('Cannot change a deleted greenhouse');
    }
  }

  private commit(
    changes: Partial<GreenhouseState>,
    actor: string,
    at: Date
  ): void {
    this.props = Object.freeze({
      ...this.props,
      ...changes,
      metadata: Metadata.update(this.props.metadata, actor, at)
    });
  }

  private static assertSoftDeleteConsistency(props: GreenhouseProps): void {
    const deleted = props.status === 'deleted';

    if (deleted !== (props.deletedAt !== undefined)) {
      throw new InvalidArgumentException(
        'Invalid Greenhouse: deletedAt is set exactly when it is deleted'
      );
    }
  }
}
