import { randomUUID } from 'node:crypto';

import {
  type BedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import {
  TransplantRecord,
  type TransplantRecordProps
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/TransplantRecord.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';

type TransplantRecordOptions = Partial<TransplantRecordProps> & {
  withoutLocations?: boolean;
};

export class TransplantRecordMother {
  static readonly DEFAULT_DAY = '2026-04-15';

  static day(value: string): CalendarDate {
    return CalendarDate.parse(value, 'transplantedAt');
  }

  static create({
    withoutLocations = false,
    ...overrides
  }: TransplantRecordOptions = {}): TransplantRecord {
    const locations = withoutLocations
      ? {}
      : { fromLocationId: randomUUID(), toLocationId: randomUUID() };

    return TransplantRecord.create({
      transplantedAt: TransplantRecordMother.day(
        TransplantRecordMother.DEFAULT_DAY
      ),
      fromBedId: randomBedId(),
      toBedId: randomBedId(),
      ...locations,
      ...overrides
    });
  }

  static between(
    fromBedId: BedId,
    toBedId: BedId,
    day: string,
    overrides: TransplantRecordOptions = {}
  ): TransplantRecord {
    return TransplantRecordMother.create({
      fromBedId,
      toBedId,
      transplantedAt: TransplantRecordMother.day(day),
      ...overrides
    });
  }

  static chainEndingIn(
    bedId: BedId,
    days: readonly string[]
  ): TransplantRecord[] {
    const beds = [...days.slice(1).map(() => randomBedId()), bedId];
    let fromBedId = randomBedId();

    return days.map((day, index) => {
      const toBedId = beds[index] ?? bedId;
      const record = TransplantRecordMother.between(fromBedId, toBedId, day);
      fromBedId = toBedId;

      return record;
    });
  }
}
