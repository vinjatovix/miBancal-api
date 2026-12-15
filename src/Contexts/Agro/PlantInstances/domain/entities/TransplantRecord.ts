import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import { createBedId, type BedId } from '../../../Beds/domain/BedId.js';

export type TransplantRecordProps = {
  transplantedAt: CalendarDate;
  fromBedId: BedId;
  fromLocationId?: string;
  toBedId: BedId;
  toLocationId?: string;
};

export type TransplantRecordPrimitives = {
  transplantedAt: string;
  fromBedId: string;
  fromLocationId?: string;
  toBedId: string;
  toLocationId?: string;
};

export class TransplantRecord {
  private constructor(
    private readonly props: Readonly<TransplantRecordProps>
  ) {}

  get transplantedAt(): CalendarDate {
    return this.props.transplantedAt;
  }

  get fromBedId(): BedId {
    return this.props.fromBedId;
  }

  get fromLocationId(): string | undefined {
    return this.props.fromLocationId;
  }

  get toBedId(): BedId {
    return this.props.toBedId;
  }

  get toLocationId(): string | undefined {
    return this.props.toLocationId;
  }

  toPrimitives(): TransplantRecordPrimitives {
    return {
      transplantedAt: this.props.transplantedAt.toString(),
      fromBedId: this.props.fromBedId,
      ...(this.props.fromLocationId !== undefined && {
        fromLocationId: this.props.fromLocationId
      }),
      toBedId: this.props.toBedId,
      ...(this.props.toLocationId !== undefined && {
        toLocationId: this.props.toLocationId
      })
    };
  }

  static create(props: TransplantRecordProps): TransplantRecord {
    if (props.fromBedId === props.toBedId) {
      throw new InvalidArgumentException(
        'A transplant must move the crop to a different bed',
        { toBedId: 'must differ from fromBedId' }
      );
    }

    return new TransplantRecord(Object.freeze({ ...props }));
  }

  static fromPrimitives(p: TransplantRecordPrimitives): TransplantRecord {
    return TransplantRecord.create({
      transplantedAt: CalendarDate.parse(p.transplantedAt, 'transplantedAt'),
      fromBedId: createBedId(p.fromBedId),
      ...(p.fromLocationId !== undefined && {
        fromLocationId: p.fromLocationId
      }),
      toBedId: createBedId(p.toBedId),
      ...(p.toLocationId !== undefined && { toLocationId: p.toLocationId })
    });
  }
}
