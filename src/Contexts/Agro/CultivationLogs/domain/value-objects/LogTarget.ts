import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';
import { type BedId, createBedId } from '../../../Beds/domain/BedId.js';
import {
  createPlantInstanceId,
  type PlantInstanceId
} from '../../../PlantInstances/domain/PlantInstanceId.js';
import {
  assertValidCropSet,
  CROP_SET_FIELD
} from '../../../shared/domain/cropSet.js';
import {
  CULTIVATION_LOG_SCOPES,
  type CultivationLogScope
} from '../entities/types/CultivationLogScope.js';
import { identifierAt, rejectField } from './fieldChecks.js';

export type LogTargetInput = {
  scope: string;
  bedId?: string | undefined;
  plantInstanceId?: string | undefined;
  plantInstanceIds?: readonly string[] | undefined;
};

export type LogTargetState =
  | { readonly scope: 'bed'; readonly bedId: BedId }
  | { readonly scope: 'instance'; readonly plantInstanceId: PlantInstanceId }
  | {
      readonly scope: 'crops';
      readonly bedId: BedId;
      readonly plantInstanceIds: readonly PlantInstanceId[];
    };

const refuseSetIn = (
  { plantInstanceIds }: LogTargetInput,
  scope: CultivationLogScope
): void => {
  if (plantInstanceIds !== undefined) {
    rejectField(CROP_SET_FIELD, `must be absent when the scope is ${scope}`);
  }
};

const refuseCropIn = (
  { plantInstanceId }: LogTargetInput,
  scope: CultivationLogScope
): void => {
  if (plantInstanceId !== undefined) {
    rejectField('plantInstanceId', `must be absent when the scope is ${scope}`);
  }
};

const bedOf = ({ bedId }: LogTargetInput, scope: CultivationLogScope): BedId =>
  bedId === undefined
    ? rejectField('bedId', `is required when the scope is ${scope}`)
    : identifierAt(createBedId, bedId, 'bedId');

export class LogTarget {
  private constructor(readonly state: LogTargetState) {}

  static create(input: LogTargetInput): LogTarget {
    const scope = requireOneOf(CULTIVATION_LOG_SCOPES, input.scope, 'scope');

    switch (scope) {
      case 'bed':
        return LogTarget.ofBed(input);
      case 'instance':
        return LogTarget.ofCrop(input);
      case 'crops':
        return LogTarget.ofCrops(input);
    }
  }

  // The bed of a stored crop entry was derived when it was recorded, so it is
  // there although a grower never gives it.
  static fromStored(stored: LogTargetInput): LogTarget {
    return LogTarget.create(
      stored.scope === 'instance' ? { ...stored, bedId: undefined } : stored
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

  get plantInstanceIds(): readonly PlantInstanceId[] | undefined {
    return this.state.scope === 'crops'
      ? this.state.plantInstanceIds
      : undefined;
  }

  get namedCropIds(): readonly PlantInstanceId[] | undefined {
    return this.state.scope === 'instance'
      ? [this.state.plantInstanceId]
      : this.plantInstanceIds;
  }

  private static ofBed(input: LogTargetInput): LogTarget {
    refuseSetIn(input, 'bed');
    refuseCropIn(input, 'bed');

    return new LogTarget({ scope: 'bed', bedId: bedOf(input, 'bed') });
  }

  private static ofCrops(input: LogTargetInput): LogTarget {
    refuseCropIn(input, 'crops');
    const bedId = bedOf(input, 'crops');
    const { plantInstanceIds } = input;
    if (plantInstanceIds === undefined) {
      return rejectField(CROP_SET_FIELD, 'is required when the scope is crops');
    }

    const ids = plantInstanceIds.map((id, index) =>
      identifierAt(createPlantInstanceId, id, `${CROP_SET_FIELD}.${index}`)
    );
    assertValidCropSet(ids);

    return new LogTarget({
      scope: 'crops',
      bedId,
      plantInstanceIds: Object.freeze(ids)
    });
  }

  private static ofCrop(input: LogTargetInput): LogTarget {
    refuseSetIn(input, 'instance');
    const { bedId, plantInstanceId } = input;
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
