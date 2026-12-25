import { describe, expect, it } from '@jest/globals';
import { BedFactory } from '../mothers/BedFactory.js';

describe('Bed relocation', () => {
  it.each(['in_ground', 'raised_bed', undefined] as const)(
    'refuses to relocate a bed of type %s',
    (bedType) => {
      const bed = BedFactory.create({
        locationId: '11111111-1111-4111-8111-111111111111',
        ...(bedType !== undefined ? { bedType } : {})
      });

      expect(() =>
        bed.relocate('22222222-2222-4222-8222-222222222222', null, 'tester')
      ).toThrow(
        'Only mobile beds (containers and seedbeds) can be relocated to another location'
      );
    }
  );

  it.each(['container', 'seedbed'] as const)(
    'relocates a mobile bed of type %s to another location',
    (bedType) => {
      const bed = BedFactory.create({
        locationId: '11111111-1111-4111-8111-111111111111',
        bedType
      });

      bed.relocate(
        '22222222-2222-4222-8222-222222222222',
        { latitude: 40.4168, longitude: -3.7038 },
        'tester'
      );

      expect(bed.locationId).toBe('22222222-2222-4222-8222-222222222222');
      expect(bed.latitude).toBe(40.4168);
      expect(bed.longitude).toBe(-3.7038);
    }
  );

  it('resets environment to outdoor when leaving a greenhouse', () => {
    const bed = BedFactory.create({
      environment: 'greenhouse',
      bedType: 'container'
    });

    bed.leaveGreenhouse('tester', new Date());

    expect(bed.environment).toBe('outdoor');
  });
});
