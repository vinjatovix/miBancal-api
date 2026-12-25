import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { createUserId, type UserId } from '../../../../Auth/domain/UserId.js';
import { AggregateRoot } from '../../../../shared/domain/entities/AggregateRoot.js';
import type { Serializable } from '../../../../shared/domain/interfaces/Serializable.js';
import type { AnomalyCategory } from '../../../Anomalies/domain/entities/types/AnomalyCategory.js';
import { type BedId, createBedId } from '../../../Beds/domain/BedId.js';
import type { PlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import {
  createCultivationLogEntryId,
  type CultivationLogEntryId
} from '../CultivationLogEntryId.js';
import { CultivationLogEntryRecorded } from '../events/index.js';
import { ReportedWork } from '../value-objects/ReportedWork.js';
import type {
  CropSnapshot,
  CultivationLogDetails,
  CultivationLogEntryPrimitives,
  CultivationLogPosition,
  CultivationLogScope,
  CultivationLogType,
  StoredCultivationLogEntry
} from './types/index.js';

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
};

export type RecordedWork = CultivationLogEntryProps & {
  readonly anomalyCategory?: AnomalyCategory | undefined;
};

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

  static record({
    anomalyCategory,
    ...props
  }: RecordedWork): CultivationLogEntry {
    if (anomalyCategory !== undefined) {
      props.reported.work.assertFightsA(anomalyCategory);
    }

    const entry = new CultivationLogEntry(props);
    entry.announce();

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
      })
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

  get notes(): string | undefined {
    return this.props.reported.notes;
  }

  get recordedAt(): Date {
    return this.props.recordedAt;
  }

  get position(): CultivationLogPosition {
    return {
      date: this.date.toString(),
      recordedAt: this.recordedAt,
      id: this.id
    };
  }

  toPrimitives(): CultivationLogEntryPrimitives {
    const { plantInstanceId, plantId, details, notes } = this;

    return {
      id: this.id,
      userId: this.userId,
      scope: this.scope,
      bedId: this.bedId,
      ...(plantInstanceId !== undefined && { plantInstanceId }),
      ...(plantId !== undefined && { plantId }),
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
      })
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
