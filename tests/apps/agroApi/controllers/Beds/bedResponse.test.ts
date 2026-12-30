import { toBedResponse } from '../../../../../src/apps/agroApi/controllers/Beds/bedResponse.js';
import { BedFactory } from '../../../../Contexts/Agro/Beds/domain/mothers/BedFactory.js';
import { PlantInstanceMother } from '../../../../Contexts/Agro/PlantInstances/domain/mothers/PlantInstanceMother.js';

describe('toBedResponse', () => {
  it('includes coordinates when present on bed', () => {
    const bed = BedFactory.create({
      latitude: 40.4168,
      longitude: -3.7038
    });

    const response = toBedResponse({ bed, cropIds: [] });

    expect(response.latitude).toBe(40.4168);
    expect(response.longitude).toBe(-3.7038);
  });

  it('includes locationId when present on bed', () => {
    const locationId = '11111111-1111-4111-8111-111111111111';
    const bed = BedFactory.create({ locationId });

    const response = toBedResponse({ bed, cropIds: [] });

    expect(response.locationId).toBe(locationId);
  });

  it('returns locationId as null when bed has null locationId', () => {
    const bed = BedFactory.create({ locationId: null });

    const response = toBedResponse({ bed, cropIds: [] });

    expect(response.locationId).toBeNull();
  });

  it('omits coordinates and legacy fields when absent on bed', () => {
    const bed = BedFactory.create();

    const response = toBedResponse({ bed, cropIds: [] });

    expect(response.latitude).toBeUndefined();
    expect(response.longitude).toBeUndefined();
    expect('postalCode' in response).toBe(false);
    expect('country' in response).toBe(false);
    expect('timezone' in response).toBe(false);
    expect('hemisphere' in response).toBe(false);
  });

  describe('environment and bed type', () => {
    const LOCATION = {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Back garden',
      latitude: 40.4168,
      longitude: -3.7038
    };

    it('carries both attributes the bed holds', () => {
      const bed = BedFactory.create({
        environment: 'indoor',
        bedType: 'seedbed'
      });

      const response = toBedResponse({ bed, cropIds: [] });

      expect(response.environment).toBe('indoor');
      expect(response.bedType).toBe('seedbed');
    });

    it('carries the attributes alongside included crops and location', () => {
      const bed = BedFactory.create({ environment: 'greenhouse' });

      const response = toBedResponse({
        bed,
        cropIds: [],
        crops: [PlantInstanceMother.create()],
        location: LOCATION
      });

      expect(response.environment).toBe('greenhouse');
      expect(response).not.toHaveProperty('bedType');
      expect(response.location).toEqual(LOCATION);
    });

    it('tells which of the included crops have a confirmed sowing', () => {
      const { plantInstances } = toBedResponse({
        bed: BedFactory.create(),
        cropIds: [],
        crops: [PlantInstanceMother.sownHere(), PlantInstanceMother.create()]
      });

      expect(plantInstances).toMatchObject([{ sownHere: true }, {}]);
      expect(plantInstances[1]).not.toHaveProperty('sownHere');
    });

    it('keeps the body of a bed holding neither, with its shape', () => {
      const response = toBedResponse({ bed: BedFactory.create(), cropIds: [] });

      expect(Object.keys(response)).toHaveLength(12);
      expect(Object.keys(response)).toEqual(
        expect.arrayContaining([
          'id',
          'userId',
          'locationId',
          'name',
          'width',
          'height',
          'depth',
          'shape',
          'metadata',
          'deleted',
          'version',
          'plantInstances'
        ])
      );
    });
  });
});
