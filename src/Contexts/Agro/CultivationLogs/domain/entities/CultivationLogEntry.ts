import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { createUserId, type UserId } from '../../../../Auth/domain/UserId.js';
import { AggregateRoot } from '../../../../shared/domain/entities/AggregateRoot.js';
import type { Serializable } from '../../../../shared/domain/interfaces/Serializable.js';
import type { AnomalyCategory } from '../../../Anomalies/domain/entities/types/AnomalyCategory.js';
import { type BedId, createBedId } from '../../../Beds/domain/BedId.js';
import {
  type GardenReach,
  sharesLocation
} from '../../../LocationSharing/domain/GardenReach.js';
import type { PlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import {
  createCultivationLogEntryId,
  type CultivationLogEntryId
} from '../CultivationLogEntryId.js';
import { CultivationLogEntryRecorded } from '../events/index.js';
import {
  type AutomaticReport,
  type HandoverReport,
  ReportedWork
} from '../value-objects/ReportedWork.js';
import type {
  CropSnapshot,
  CultivationLogDetails,
  CultivationLogEntryPrimitives,
  CultivationLogEntryView,
  CultivationLogPosition,
  CultivationLogScope,
  CultivationLogType,
  StoredCultivationLogEntry
} from './types/index.js';

type TraceFields = Pick<
  CultivationLogEntryPrimitives,
  'recordedBy' | 'originLocationId' | 'originLocationName' | 'version'
>;

const traceFieldsOf = ({
  recordedBy,
  originLocationId,
  originLocationName,
  version
}: Readonly<TraceFields>): TraceFields => ({
  ...(recordedBy !== undefined && { recordedBy }),
  ...(originLocationId !== undefined && { originLocationId }),
  ...(originLocationName !== undefined && { originLocationName }),
  ...(version !== undefined && { version })
});

type TargetFields = Pick<
  CultivationLogEntryPrimitives,
  'plantInstanceId' | 'plantInstanceIds' | 'plantId'
>;

const targetFieldsOf = ({ target, plantId }: ReportedWork): TargetFields => {
  const { plantInstanceId, plantInstanceIds } = target;

  return {
    ...(plantInstanceId !== undefined && { plantInstanceId }),
    ...(plantInstanceIds !== undefined && {
      plantInstanceIds: [...plantInstanceIds]
    }),
    ...(plantId !== undefined && { plantId })
  };
};

type CultivationLogEntryProps = {
  readonly id: CultivationLogEntryId;
  readonly userId: UserId;
  readonly bedId: BedId;
  readonly reported: ReportedWork;
  readonly recordedAt: Date;
  readonly bedName?: string | null;
  readonly locationId?: string | null;
  readonly locationName?: string | null;
  readonly originBedName?: string | null;
  readonly cropsSnapshot?: ReadonlyArray<CropSnapshot>;
} & Readonly<TraceFields>;

export type RecordedWork = Omit<CultivationLogEntryProps, 'version'> & {
  readonly recordedBy: string;
  readonly anomalyCategory?: AnomalyCategory | undefined;
};

export type RecordedHandover = Pick<
  CultivationLogEntryProps,
  | 'id'
  | 'userId'
  | 'bedId'
  | 'recordedAt'
  | 'bedName'
  | 'locationId'
  | 'locationName'
  | 'cropsSnapshot'
> &
  HandoverReport & { readonly recordedBy: string };

export type AutomaticWork = Pick<
  CultivationLogEntryProps,
  | 'id'
  | 'userId'
  | 'recordedAt'
  | 'bedName'
  | 'locationId'
  | 'locationName'
  | 'originBedName'
  | 'originLocationId'
  | 'originLocationName'
> &
  Omit<AutomaticReport, 'plantInstanceIds'> & {
    readonly recordedBy: string;
    readonly crops: readonly CropSnapshot[];
  };

const idsOf = (crops: readonly CropSnapshot[]): string[] =>
  crops.map(({ plantInstanceId }) => plantInstanceId);

export class CultivationLogEntry
  extends AggregateRoot<CultivationLogEntryId>
  implements Serializable<CultivationLogEntryPrimitives>
{
  readonly #bedName: string | null | undefined;
  readonly #locationId: string | null | undefined;
  readonly #locationName: string | null | undefined;
  readonly #originBedName: string | null | undefined;
  readonly #cropsSnapshot: ReadonlyArray<CropSnapshot> | undefined;

  private constructor(private readonly props: CultivationLogEntryProps) {
    super(props.id);
    this.#bedName = props.bedName;
    this.#locationId = props.locationId;
    this.#locationName = props.locationName;
    this.#originBedName = props.originBedName;
    this.#cropsSnapshot = props.cropsSnapshot;
  }

  static record(work: RecordedWork): CultivationLogEntry {
    const entry = CultivationLogEntry.recordPlanned(work);
    entry.announce();

    return entry;
  }

  /** Not announced: whoever completes the reminder already reacts to it. */
  static recordPlanned({
    anomalyCategory,
    ...props
  }: RecordedWork): CultivationLogEntry {
    if (anomalyCategory !== undefined) {
      props.reported.work.assertFightsA(anomalyCategory);
    }

    return new CultivationLogEntry(props);
  }

  static recordHandover({
    target,
    date,
    direction,
    ...props
  }: RecordedHandover): CultivationLogEntry {
    return new CultivationLogEntry({
      ...props,
      reported: ReportedWork.ofHandover({ target, date, direction })
    });
  }

  /** Written from another action: nobody reported it, so nothing is checked. */
  static recordAutomatic({
    type,
    date,
    bedChange,
    nursery,
    crops,
    ...props
  }: AutomaticWork): CultivationLogEntry {
    const entry = new CultivationLogEntry({
      ...props,
      reported: ReportedWork.ofAutomatic({
        type,
        bedId: props.bedId,
        plantInstanceIds: idsOf(crops),
        date,
        bedChange,
        nursery
      }),
      cropsSnapshot: crops
    });
    if (bedChange !== undefined) entry.announce();

    return entry;
  }

  static fromPrimitives(
    stored: StoredCultivationLogEntry
  ): CultivationLogEntry {
    return new CultivationLogEntry({
      id: createCultivationLogEntryId(stored.id),
      userId: createUserId(stored.userId),
      bedId: createBedId(stored.bedId),
      reported: ReportedWork.fromStored(stored),
      recordedAt: stored.recordedAt,
      ...(stored.bedName !== undefined && { bedName: stored.bedName }),
      ...(stored.locationId !== undefined && { locationId: stored.locationId }),
      ...(stored.locationName !== undefined && {
        locationName: stored.locationName
      }),
      ...(stored.originBedName !== undefined && {
        originBedName: stored.originBedName
      }),
      ...(stored.cropsSnapshot !== undefined && {
        cropsSnapshot: stored.cropsSnapshot
      }),
      ...traceFieldsOf(stored)
    });
  }

  get userId(): UserId {
    return this.props.userId;
  }

  get scope(): CultivationLogScope {
    return this.props.reported.target.scope;
  }

  get bedId(): BedId {
    return this.props.bedId;
  }

  get bedName(): string | null {
    return this.#bedName ?? null;
  }

  get locationId(): string | null {
    return this.#locationId ?? null;
  }

  get locationName(): string | null {
    return this.#locationName ?? null;
  }

  get originBedName(): string | null {
    return this.#originBedName ?? null;
  }

  get cropsSnapshot(): ReadonlyArray<CropSnapshot> {
    return this.#cropsSnapshot ?? [];
  }

  get plantInstanceId(): PlantInstanceId | undefined {
    return this.props.reported.target.plantInstanceId;
  }

  /** The crops that the entry names; `undefined` for work on a whole bed. */
  get namedCropIds(): readonly PlantInstanceId[] | undefined {
    return this.props.reported.target.namedCropIds;
  }

  get plantId(): PlantId | undefined {
    return this.props.reported.plantId;
  }

  get type(): CultivationLogType {
    return this.props.reported.work.type;
  }

  get date(): CalendarDate {
    return this.props.reported.date;
  }

  get details(): CultivationLogDetails | undefined {
    return this.props.reported.work.details;
  }

  get anomalySlug(): string | undefined {
    return this.props.reported.work.anomalySlug;
  }

  get nursery(): string | undefined {
    return this.props.reported.work.nursery;
  }

  get notes(): string | undefined {
    return this.props.reported.notes;
  }

  get recordedAt(): Date {
    return this.props.recordedAt;
  }

  get recordedBy(): string | undefined {
    return this.props.recordedBy;
  }

  get originLocationId(): string | undefined {
    return this.props.originLocationId;
  }

  get originLocationName(): string | undefined {
    return this.props.originLocationName;
  }

  get version(): number {
    return this.props.version ?? 0;
  }

  get position(): CultivationLogPosition {
    return {
      date: this.date.toString(),
      recordedAt: this.recordedAt,
      id: this.id
    };
  }

  /** `null` when nothing of the entry happened where the reader can look. */
  seenFrom(reach: GardenReach): Nullable<CultivationLogEntryView> {
    const complete = {
      kind: 'complete',
      fields: this.toPrimitives()
    } as const;
    if (reach.ownerId === this.userId) return complete;

    const isOriginShared = sharesLocation(
      reach,
      this.userId,
      this.originLocationId
    );
    if (!sharesLocation(reach, this.userId, this.locationId)) {
      return isOriginShared ? this.departure() : null;
    }

    return isOriginShared ? complete : (this.arrival() ?? complete);
  }

  /** The same work on other crops, as when one of them is corrected. */
  withCrops(crops: readonly CropSnapshot[]): CultivationLogEntry {
    return new CultivationLogEntry({
      ...this.props,
      reported: this.props.reported.onCrops(this.bedId, idsOf(crops)),
      cropsSnapshot: crops,
      version: this.version + 1
    });
  }

  toPrimitives(): CultivationLogEntryPrimitives {
    const { details, notes } = this;

    return {
      id: this.id,
      userId: this.userId,
      scope: this.scope,
      bedId: this.bedId,
      ...targetFieldsOf(this.props.reported),
      type: this.type,
      date: this.date.toString(),
      ...(details !== undefined && { details }),
      ...(notes !== undefined && { notes }),
      recordedAt: this.recordedAt,
      ...(this.#bedName !== undefined && { bedName: this.#bedName }),
      ...(this.#locationId !== undefined && { locationId: this.#locationId }),
      ...(this.#locationName !== undefined && {
        locationName: this.#locationName
      }),
      ...(this.#originBedName !== undefined && {
        originBedName: this.#originBedName
      }),
      ...(this.#cropsSnapshot !== undefined && {
        cropsSnapshot: [...this.#cropsSnapshot]
      }),
      ...traceFieldsOf(this.props)
    };
  }

  private arrival(): Nullable<CultivationLogEntryView> {
    const { bedChange } = this.props.reported.work;
    if (bedChange === undefined) return null;
    const {
      originBedName: _originBedName,
      originLocationId: _originLocationId,
      originLocationName: _originLocationName,
      version: _version,
      ...fields
    } = this.toPrimitives();

    return {
      kind: 'arrival',
      fields: { ...fields, details: { toBedId: bedChange.toBedId } }
    };
  }

  private departure(): Nullable<CultivationLogEntryView> {
    const { bedChange } = this.props.reported.work;
    if (bedChange === undefined) return null;
    const {
      bedName: _bedName,
      locationId: _locationId,
      locationName: _locationName,
      notes: _notes,
      version: _version,
      originBedName,
      originLocationId,
      originLocationName,
      ...fields
    } = this.toPrimitives();

    return {
      kind: 'departure',
      fields: {
        ...fields,
        bedId: bedChange.fromBedId,
        ...(originBedName !== undefined && { bedName: originBedName }),
        ...(originLocationId !== undefined && { locationId: originLocationId }),
        ...(originLocationName !== undefined && {
          locationName: originLocationName
        }),
        details: { fromBedId: bedChange.fromBedId }
      }
    };
  }

  private announce(): void {
    const { plantInstanceId } = this;

    this.record(
      new CultivationLogEntryRecorded(
        {
          cultivationLogEntryId: this.id,
          ownerId: this.userId,
          bedId: this.bedId,
          ...(plantInstanceId !== undefined && { plantInstanceId }),
          type: this.type,
          date: this.date.toString()
        },
        this.recordedAt
      )
    );
  }
}
