import { boundedText } from '../../../../../shared/domain/utils/boundedText.js';
import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';
import { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { BedId } from '../../../Beds/domain/BedId.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import {
  idsAt,
  indexesWhere,
  keyedByIndex,
  rejectCropSet
} from '../../../shared/domain/cropSet.js';
import type {
  HandoverDirection,
  TransplantDetails,
  UncheckedDetails
} from '../entities/types/CultivationLogDetails.js';
import {
  CULTIVATION_LOG_SCOPES,
  type CultivationLogScope
} from '../entities/types/CultivationLogScope.js';
import {
  type AutomaticCropSetLogType,
  CULTIVATION_LOG_TYPES,
  type CultivationLogType,
  isAutomaticCropSetType,
  REPORTABLE_LOG_TYPES
} from '../entities/types/CultivationLogType.js';
import type { LoggedCrop } from '../LoggedCrop.js';
import { rejectField } from './fieldChecks.js';
import { speciesOf } from './loggedSpecies.js';
import { LoggedWork } from './LoggedWork.js';
import { LogTarget, type LogTargetInput } from './LogTarget.js';

export const LOG_NOTES_MAX_LENGTH = 1000;

export type ReportedWorkInput = LogTargetInput & {
  type: string;
  plantId?: string | undefined;
  date: string;
  details?: UncheckedDetails | undefined;
  notes?: string | undefined;
};

export type HandoverReport = {
  readonly target: LogTargetInput;
  readonly date: CalendarDate;
  readonly direction: HandoverDirection;
};

export type AutomaticReport = {
  readonly type: AutomaticCropSetLogType | 'transplant';
  readonly bedId: BedId;
  readonly plantInstanceIds: readonly string[];
  readonly date: CalendarDate;
  readonly bedChange?: TransplantDetails | undefined;
  readonly nursery?: string | undefined;
};

type ReportedWorkProps = {
  readonly target: LogTarget;
  readonly plantId?: PlantId;
  readonly date: CalendarDate;
  readonly work: LoggedWork;
  readonly notes?: string;
};

const REPORTED_TRANSPLANT_SCOPES = ['instance'] as const;
const STORED_TRANSPLANT_SCOPES = ['instance', 'crops'] as const;

const assertOnlyCropsMove = (
  type: CultivationLogType,
  scope: CultivationLogScope,
  transplantScopes: readonly CultivationLogScope[]
): void => {
  if (type === 'transplant' && !transplantScopes.includes(scope)) {
    rejectField(
      'scope',
      `must be ${transplantScopes.join(' or ')} when the type is transplant`
    );
  }
};

const assertNamesASet = (type: CultivationLogType, scope: string): void => {
  if (isAutomaticCropSetType(type) && scope !== 'crops') {
    rejectField('scope', `must be crops when the type is ${type}`);
  }
};

const assertHasStarted = (day: CalendarDate, now: Date): void => {
  if (CalendarDate.latestDayOnEarth(now).isBefore(day)) {
    rejectField('date', 'must not be in the future');
  }
};

const assertAllStoodIn = (
  bedId: BedId,
  day: CalendarDate,
  crops: readonly LoggedCrop[]
): void => {
  const elsewhere = indexesWhere(crops, (crop) => crop.bedOn(day) !== bedId);
  if (elsewhere.length === 0) return;

  const ids = crops.map(({ id }) => id);
  throw new InvalidArgumentException(
    `Crops were not in that bed on that day: ${idsAt(ids, elsewhere)}`,
    keyedByIndex(elsewhere, 'must have been in that bed on that day')
  );
};

const assertOneSpecies = (crops: readonly LoggedCrop[]): void => {
  if (new Set(crops.map(({ plantId }) => plantId)).size > 1) {
    rejectCropSet('must be of one species when the type is harvest');
  }
};

export class ReportedWork {
  private constructor(private readonly props: ReportedWorkProps) {}

  static create(input: ReportedWorkInput, now: Date): ReportedWork {
    return ReportedWork.parse(input, {
      types: REPORTABLE_LOG_TYPES,
      transplantScopes: REPORTED_TRANSPLANT_SCOPES,
      targetOf: (target) => LogTarget.create(target),
      checkDay: (day) => assertHasStarted(day, now)
    });
  }

  static fromStored(stored: ReportedWorkInput): ReportedWork {
    return ReportedWork.parse(stored, {
      types: CULTIVATION_LOG_TYPES,
      transplantScopes: STORED_TRANSPLANT_SCOPES,
      targetOf: (target) => LogTarget.fromStored(target),
      checkDay: () => undefined
    });
  }

  static ofHandover({ target, date, direction }: HandoverReport): ReportedWork {
    return new ReportedWork({
      target: LogTarget.create(target),
      date,
      work: LoggedWork.create('handover', { direction })
    });
  }

  static ofAutomatic({
    type,
    bedId,
    plantInstanceIds,
    date,
    bedChange,
    nursery
  }: AutomaticReport): ReportedWork {
    const [plantInstanceId, ...others] = plantInstanceIds;
    const movesOneCrop = type === 'transplant' && others.length === 0;

    return new ReportedWork({
      target: LogTarget.create(
        movesOneCrop
          ? { scope: 'instance', plantInstanceId }
          : { scope: 'crops', bedId, plantInstanceIds }
      ),
      date,
      work: LoggedWork.create(type, { ...bedChange, nursery })
    });
  }

  // The order of the checks is part of the contract: the first one that fails
  // is the one reported.
  private static parse(
    input: ReportedWorkInput,
    {
      types,
      transplantScopes,
      targetOf,
      checkDay
    }: {
      types: readonly CultivationLogType[];
      transplantScopes: readonly CultivationLogScope[];
      targetOf: (target: LogTargetInput) => LogTarget;
      checkDay: (day: CalendarDate) => void;
    }
  ): ReportedWork {
    const scope = requireOneOf(CULTIVATION_LOG_SCOPES, input.scope, 'scope');
    const type = requireOneOf(types, input.type, 'type');
    const target = targetOf(input);
    assertOnlyCropsMove(type, scope, transplantScopes);
    assertNamesASet(type, scope);
    const plantId = speciesOf({ scope, type, plantId: input.plantId });

    const date = CalendarDate.parse(input.date, 'date');
    checkDay(date);

    return new ReportedWork({
      target,
      ...(plantId !== undefined && { plantId }),
      date,
      work: LoggedWork.create(type, input.details),
      ...(input.notes !== undefined && {
        notes: boundedText(input.notes, 'notes', LOG_NOTES_MAX_LENGTH)
      })
    });
  }

  get target(): LogTarget {
    return this.props.target;
  }

  get plantId(): PlantId | undefined {
    return this.props.plantId;
  }

  get date(): CalendarDate {
    return this.props.date;
  }

  get work(): LoggedWork {
    return this.props.work;
  }

  get notes(): string | undefined {
    return this.props.notes;
  }

  onCrops(bedId: BedId, plantInstanceIds: readonly string[]): ReportedWork {
    return new ReportedWork({
      ...this.props,
      target: LogTarget.create({ scope: 'crops', bedId, plantInstanceIds })
    });
  }

  assertDoneOn(crops: readonly LoggedCrop[], bedId: BedId): void {
    const { date, work } = this.props;

    assertAllStoodIn(bedId, date, crops);
    if (work.type === 'harvest') assertOneSpecies(crops);
  }

  bedIn(crop: LoggedCrop): BedId {
    const { date, work } = this.props;
    const { bedChange } = work;

    if (bedChange === undefined) {
      return (
        crop.bedOn(date) ??
        rejectField('date', 'must be a day the crop was in a bed')
      );
    }

    return crop.hasMoved({ on: date, ...bedChange })
      ? bedChange.toBedId
      : rejectField('date', 'must be the day of that move of the crop');
  }
}
