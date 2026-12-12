import { outlookSiteOf } from '../../../../../src/Contexts/Agro/Locations/domain/outlookSite.js';
import { LocationFactory } from './mothers/LocationFactory.js';

describe('outlookSiteOf', () => {
  it.each([
    [40.4168, 'north'],
    [-34.6, 'south']
  ])(
    'gives the coordinates and hemisphere of a location at latitude %d',
    (latitude, hemisphere) => {
      const location = LocationFactory.domainBase({
        latitude,
        longitude: -3.7038
      });

      expect(outlookSiteOf(location)).toStrictEqual({
        coordinates: { latitude, longitude: -3.7038 },
        hemisphere
      });
    }
  );

  it('gives no site for a location without coordinates', () => {
    expect(outlookSiteOf(LocationFactory.withoutCoordinates())).toBeUndefined();
  });
});
