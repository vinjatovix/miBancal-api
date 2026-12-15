import type { UserId } from '../../../../../Auth/domain/UserId.js';
import type { Metadata } from '../../../../../shared/domain/valueObject/Metadata.js';
import type { PositiveNumber } from '../../../../../shared/domain/valueObject/PositiveNumber.js';
import type { Point2D } from '../../../../shared/domain/spatial/types/Vector2DPrimitives.js';
import type { GreenhouseId } from '../../GreenhouseId.js';
import type { GreenhouseName } from '../../GreenhouseName.js';
import type { GreenhouseShape } from '../../valueObjects/GreenhouseShape.js';
import type { GreenhouseStatus } from './GreenhouseStatus.js';

export type GreenhouseProps = {
  id: GreenhouseId;
  userId: UserId;
  locationId: string;
  name: GreenhouseName;
  width: PositiveNumber;
  height: PositiveNumber;
  shape?: GreenhouseShape;
  position?: Point2D | undefined;
  rotation?: number | undefined;
  status?: GreenhouseStatus;
  deletedAt?: Date;
  metadata: Metadata;
  version?: number;
};
