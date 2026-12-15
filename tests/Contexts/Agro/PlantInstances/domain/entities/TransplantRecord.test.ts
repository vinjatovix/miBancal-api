import { randomUUID } from 'node:crypto';

import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { TransplantRecord } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/TransplantRecord.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { domainErrorFields } from '../../../../../shared/domain/errors/domainErrorFields.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';

describe('TransplantRecord', () => {
  it('keeps the day, both beds and both locations of a move', () => {
    const fromBedId = randomBedId();
    const toBedId = randomBedId();
    const fromLocationId = randomUUID();
    const toLocationId = randomUUID();

    const record = TransplantRecord.create({
      transplantedAt: TransplantRecordMother.day('2026-04-15'),
      fromBedId,
      fromLocationId,
      toBedId,
      toLocationId
    });

    expect(record.transplantedAt.toString()).toBe('2026-04-15');
    expect(record.fromBedId).toBe(fromBedId);
    expect(record.fromLocationId).toBe(fromLocationId);
    expect(record.toBedId).toBe(toBedId);
    expect(record.toLocationId).toBe(toLocationId);
  });

  it('refuses a move that stays in the same bed', () => {
    const bedId = randomBedId();

    expect(() =>
      TransplantRecordMother.between(bedId, bedId, '2026-04-15')
    ).toThrow(InvalidArgumentException);
  });

  it('serialises the day as a calendar day', () => {
    const primitives = TransplantRecordMother.create({
      transplantedAt: TransplantRecordMother.day('2026-05-02')
    }).toPrimitives();

    expect(primitives.transplantedAt).toBe('2026-05-02');
  });

  it('omits the locations when the beds had none', () => {
    const primitives = TransplantRecordMother.create({
      withoutLocations: true
    }).toPrimitives();

    expect('fromLocationId' in primitives).toBe(false);
    expect('toLocationId' in primitives).toBe(false);
  });

  it.each([
    ['with locations', false],
    ['without locations', true]
  ])('round-trips through primitives %s', (_label, withoutLocations) => {
    const primitives = TransplantRecordMother.create({
      withoutLocations
    }).toPrimitives();

    expect(TransplantRecord.fromPrimitives(primitives).toPrimitives()).toEqual(
      primitives
    );
  });

  it('refuses a stored day that is not a real calendar day', () => {
    const primitives = TransplantRecordMother.create().toPrimitives();

    expect(
      domainErrorFields(() =>
        TransplantRecord.fromPrimitives({
          ...primitives,
          transplantedAt: '2026-02-30'
        })
      )
    ).toContain('transplantedAt');
  });
});
