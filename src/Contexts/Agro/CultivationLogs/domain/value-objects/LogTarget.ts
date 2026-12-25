import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';
import { type BedId, createBedId } from '../../../Beds/domain/BedId.js';
import {
  createPlantInstanceId,
  type PlantInstanceId
} from '../../../PlantInstances/domain/PlantInstanceId.js';
import {
  CULTIVATION_LOG_SCOPES,
  type CultivationLogScope
} from '../entities/types/CultivationLogScope.js';
import { identifierAt, rejectField } from './fieldChecks.js';

export type LogTargetInput = {
  scope: string;
  bedId?: string | undefined;
  plantInstanceId?: string | undefined;
};

export type LogTargetState =
  | { readonly scope: 'bed'; readonly bedId: BedId }
  | { readonly scope: 'instance'; readonly plantInstanceId: PlantInstanceId };

export class LogTarget {
  private constructor(readonly state: LogTargetState) {}

  static create(input: LogTargetInput): LogTarget {
    const scope = requireOneOf(CULTIVATION_LOG_SCOPES, input.scope, 'scope');

    return scope === 'bed' ? LogTarget.ofBed(input) : LogTarget.ofCrop(input);
  }

  // The bed of a stored crop entry was derived when it was recorded, so it is
  // there although a grower never gives it.
  static fromStored({
    scope,
    bedId,
    plantInstanceId
  }: LogTargetInput): LogTarget {
    return LogTarget.create(
      scope === 'instance'
        ? { scope, plantInstanceId }
        : { scope, bedId, plantInstanceId }
    );
  }

  get scope(): CultivationLogScope {
    return this.state.scope;
  }

  get plantInstanceId(): PlantInstanceId | undefined {
    return this.state.scope === 'instance'
      ? this.state.plantInstanceId
      : undefined;
  }

  private static ofBed({ bedId, plantInstanceId }: LogTargetInput): LogTarget {
    if (plantInstanceId !== undefined) {
      rejectField('plantInstanceId', 'must be absent when the scope is bed');
    }
    if (bedId === undefined) {
      return rejectField('bedId', 'is required when the scope is bed');
    }

    return new LogTarget({
      scope: 'bed',
      bedId: identifierAt(createBedId, bedId, 'bedId')
    });
  }

  private static ofCrop({ bedId, plantInstanceId }: LogTargetInput): LogTarget {
    if (plantInstanceId === undefined) {
      return rejectField(
        'plantInstanceId',
        'is required when the scope is instance'
      );
    }
    if (bedId !== undefined) {
      rejectField(
        'bedId',
        'must be absent when the scope is instance: the crop gives it'
      );
    }

    return new LogTarget({
      scope: 'instance',
      plantInstanceId: identifierAt(
        createPlantInstanceId,
        plantInstanceId,
        'plantInstanceId'
      )
    });
  }
}
