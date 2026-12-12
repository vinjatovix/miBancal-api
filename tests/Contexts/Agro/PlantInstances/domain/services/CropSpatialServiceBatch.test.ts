import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { OutlineMother } from '../../../Beds/domain/mothers/OutlineMother.js';

describe('CropSpatialService - Batch Operations', () => {
  const service = new CropSpatialService();
  const bed = OutlineMother.rectangle(100, 200);

  describe('validateBatchPlacement', () => {
    it('allows valid placement of multiple non-colliding crops within bounds', () => {
      const items = [
        { itemIndex: 0, position: { x: 20, y: 20 }, vitalRadiusCm: 10 },
        { itemIndex: 1, position: { x: 50, y: 50 }, vitalRadiusCm: 10 },
        { itemIndex: 2, position: { x: 80, y: 80 }, vitalRadiusCm: 10 }
      ];
      const existingCrops = [
        { id: 'existing-1', position: { x: 90, y: 150 }, vitalRadiusCm: 10 }
      ];

      expect(() =>
        service.validateBatchPlacement({
          bed,
          items,
          existingCrops,
          rule: 'spacing'
        })
      ).not.toThrow();
    });

    it.each([
      [-5, 50, '(-5, 50)'],
      [105, 50, '(105, 50)'],
      [50, -5, '(50, -5)'],
      [50, 205, '(50, 205)']
    ])(
      'throws structured DomainConflictException when item has out of bounds coordinates (%i, %i)',
      (x, y, expectedCoords) => {
        const items = [
          { itemIndex: 0, position: { x: 20, y: 20 }, vitalRadiusCm: 10 },
          { itemIndex: 1, position: { x, y }, vitalRadiusCm: 10 }
        ];

        let thrownError: DomainConflictException | undefined;
        try {
          service.validateBatchPlacement({
            bed,
            items,
            existingCrops: [],
            rule: 'spacing'
          });
        } catch (error) {
          if (error instanceof DomainConflictException) {
            thrownError = error;
          }
        }

        expect(thrownError).toBeDefined();
        expect(thrownError?.message).toBe(
          'Crop position is outside bed boundaries'
        );
        expect(thrownError?.errors).toEqual({
          conflictType: 'bounds',
          itemIndex: '1',
          coordinates: expectedCoords,
          bedBounds: '100x200'
        });
      }
    );

    it('throws structured DomainConflictException when two batch items collide internally', () => {
      const items = [
        {
          itemIndex: 0,
          id: 'crop-1',
          position: { x: 20, y: 20 },
          vitalRadiusCm: 10
        },
        {
          itemIndex: 1,
          id: 'crop-2',
          position: { x: 30, y: 20 },
          vitalRadiusCm: 10
        }
      ];

      let thrownError: DomainConflictException | undefined;
      try {
        service.validateBatchPlacement({
          bed,
          items,
          existingCrops: [],
          rule: 'spacing'
        });
      } catch (error) {
        if (error instanceof DomainConflictException) {
          thrownError = error;
        }
      }

      expect(thrownError).toBeDefined();
      expect(thrownError?.message).toBe(
        'Spatial collision detected within batch'
      );
      expect(thrownError?.errors).toEqual({
        conflictType: 'internal',
        itemIndex: '0',
        collidingWithIndex: '1',
        cropId: 'crop-1',
        distance: '10.00cm',
        minRequired: '20.00cm'
      });
    });

    it('throws structured DomainConflictException when a batch item collides with an existing crop', () => {
      const items = [
        {
          itemIndex: 0,
          id: 'new-crop',
          position: { x: 25, y: 20 },
          vitalRadiusCm: 10
        }
      ];
      const existingCrops = [
        { id: 'fixed-crop-1', position: { x: 30, y: 20 }, vitalRadiusCm: 10 }
      ];

      let thrownError: DomainConflictException | undefined;
      try {
        service.validateBatchPlacement({
          bed,
          items,
          existingCrops,
          rule: 'spacing'
        });
      } catch (error) {
        if (error instanceof DomainConflictException) {
          thrownError = error;
        }
      }

      expect(thrownError).toBeDefined();
      expect(thrownError?.message).toBe(
        'Spatial collision detected with existing crop'
      );
      expect(thrownError?.errors).toEqual({
        conflictType: 'existing',
        itemIndex: '0',
        collidingWithCropId: 'fixed-crop-1',
        cropId: 'new-crop',
        distance: '5.00cm',
        minRequired: '20.00cm'
      });
    });

    it('ignores batch items and existing crops that lack coordinates', () => {
      const items = [
        {
          itemIndex: 0,
          id: 'unplaced-item',
          position: undefined,
          vitalRadiusCm: 10
        },
        {
          itemIndex: 1,
          id: 'placed-item',
          position: { x: 50, y: 50 },
          vitalRadiusCm: 10
        }
      ];
      const existingCrops = [
        { id: 'existing-unplaced', position: undefined, vitalRadiusCm: 10 }
      ];

      expect(() =>
        service.validateBatchPlacement({
          bed,
          items,
          existingCrops,
          rule: 'spacing'
        })
      ).not.toThrow();
    });

    it('ignores items and existing crops with vitalRadiusCm equal to or less than zero', () => {
      const items = [
        {
          itemIndex: 0,
          id: 'zero-radius-item',
          position: { x: 50, y: 50 },
          vitalRadiusCm: 0
        },
        {
          itemIndex: 1,
          id: 'overlapping-item',
          position: { x: 50, y: 50 },
          vitalRadiusCm: 10
        }
      ];
      const existingCrops = [
        { id: 'zero-existing', position: { x: 50, y: 50 }, vitalRadiusCm: 0 }
      ];

      expect(() =>
        service.validateBatchPlacement({
          bed,
          items,
          existingCrops,
          rule: 'spacing'
        })
      ).not.toThrow();
    });
  });

  describe('validateBatchMovement', () => {
    it('allows positions swap between two batch crops without self-blocking', () => {
      const items = [
        {
          itemIndex: 0,
          id: 'crop-a',
          position: { x: 50, y: 50 },
          vitalRadiusCm: 10
        },
        {
          itemIndex: 1,
          id: 'crop-b',
          position: { x: 20, y: 20 },
          vitalRadiusCm: 10
        }
      ];
      const existingCrops = [
        { id: 'crop-a', position: { x: 20, y: 20 }, vitalRadiusCm: 10 },
        { id: 'crop-b', position: { x: 50, y: 50 }, vitalRadiusCm: 10 }
      ];

      expect(() =>
        service.validateBatchMovement({
          bed,
          rule: 'spacing',
          items,
          existingCrops,
          excludeCropIds: new Set(['crop-a', 'crop-b'])
        })
      ).not.toThrow();
    });

    it('allows joint shift of crops where one moves to another previous position', () => {
      const items = [
        {
          itemIndex: 0,
          id: 'crop-a',
          position: { x: 40, y: 20 },
          vitalRadiusCm: 10
        },
        {
          itemIndex: 1,
          id: 'crop-b',
          position: { x: 60, y: 20 },
          vitalRadiusCm: 10
        }
      ];
      const existingCrops = [
        { id: 'crop-a', position: { x: 20, y: 20 }, vitalRadiusCm: 10 },
        { id: 'crop-b', position: { x: 40, y: 20 }, vitalRadiusCm: 10 }
      ];

      expect(() =>
        service.validateBatchMovement({
          bed,
          rule: 'spacing',
          items,
          existingCrops,
          excludeCropIds: new Set(['crop-a', 'crop-b'])
        })
      ).not.toThrow();
    });

    it('throws structured DomainConflictException when relocated crop collides with a fixed neighbor', () => {
      const items = [
        {
          itemIndex: 0,
          id: 'moving-crop',
          position: { x: 30, y: 30 },
          vitalRadiusCm: 10
        }
      ];
      const existingCrops = [
        { id: 'moving-crop', position: { x: 80, y: 80 }, vitalRadiusCm: 10 },
        { id: 'fixed-crop', position: { x: 35, y: 30 }, vitalRadiusCm: 10 }
      ];

      let thrownError: DomainConflictException | undefined;
      try {
        service.validateBatchMovement({
          bed,
          rule: 'spacing',
          items,
          existingCrops,
          excludeCropIds: new Set(['moving-crop'])
        });
      } catch (error) {
        if (error instanceof DomainConflictException) {
          thrownError = error;
        }
      }

      expect(thrownError).toBeDefined();
      expect(thrownError?.message).toBe(
        'Spatial collision detected with existing crop'
      );
      expect(thrownError?.errors?.conflictType).toBe('existing');
      expect(thrownError?.errors?.collidingWithCropId).toBe('fixed-crop');
    });
  });

  describe('one crop per position', () => {
    const rule = 'onePerPosition' as const;
    const seedbed = OutlineMother.rectangle(60, 40);

    const conflictOf = (
      run: () => void
    ): DomainConflictException | undefined => {
      let thrown: unknown;
      try {
        run();
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(DomainConflictException);
      return thrown instanceof DomainConflictException ? thrown : undefined;
    };

    const tray = (count: number, vitalRadiusCm: number) =>
      Array.from({ length: count }, (_, index) => ({
        itemIndex: index,
        position: { x: 3 + (index % 6) * 3, y: 3 + Math.floor(index / 6) * 3 },
        vitalRadiusCm
      }));

    it('accepts a 24-cell tray 3 cm apart next to existing crops', () => {
      expect(() =>
        service.validateBatchPlacement({
          bed: seedbed,
          rule,
          items: tray(24, 30),
          existingCrops: [
            { id: 'existing', position: { x: 3, y: 15 }, vitalRadiusCm: 30 }
          ]
        })
      ).not.toThrow();
    });

    it('refuses two items at the same position', () => {
      const conflict = conflictOf(() =>
        service.validateBatchPlacement({
          bed: seedbed,
          rule,
          items: [
            { itemIndex: 0, position: { x: 9, y: 9 }, vitalRadiusCm: 0 },
            { itemIndex: 1, position: { x: 9, y: 9 }, vitalRadiusCm: 0 }
          ],
          existingCrops: []
        })
      );

      expect(conflict?.errors).toEqual({
        conflictType: 'internal',
        itemIndex: '0',
        collidingWithIndex: '1',
        coordinates: '(9, 9)',
        rule: 'onePerPosition'
      });
    });

    it('refuses an item at the position of an existing crop', () => {
      const conflict = conflictOf(() =>
        service.validateBatchPlacement({
          bed: seedbed,
          rule,
          items: [
            {
              itemIndex: 0,
              id: 'new-crop',
              position: { x: 9, y: 9 },
              vitalRadiusCm: 25
            }
          ],
          existingCrops: [
            { id: 'existing', position: { x: 9, y: 9 }, vitalRadiusCm: 25 }
          ]
        })
      );

      expect(conflict?.errors).toMatchObject({
        conflictType: 'existing',
        itemIndex: '0',
        collidingWithCropId: 'existing',
        cropId: 'new-crop',
        coordinates: '(9, 9)',
        rule: 'onePerPosition'
      });
      expect(conflict?.errors).not.toHaveProperty('distance');
      expect(conflict?.errors).not.toHaveProperty('minRequired');
    });

    it('skips the crops being moved by the batch', () => {
      expect(() =>
        service.validateBatchMovement({
          bed: seedbed,
          rule,
          items: [
            {
              itemIndex: 0,
              id: 'crop-a',
              position: { x: 9, y: 9 },
              vitalRadiusCm: 25
            }
          ],
          existingCrops: [
            { id: 'crop-a', position: { x: 9, y: 9 }, vitalRadiusCm: 25 }
          ],
          excludeCropIds: ['crop-a']
        })
      ).not.toThrow();
    });

    it('ignores items without a position', () => {
      expect(() =>
        service.validateBatchPlacement({
          bed: seedbed,
          rule,
          items: [
            { itemIndex: 0, vitalRadiusCm: 25 },
            { itemIndex: 1, vitalRadiusCm: 25 }
          ],
          existingCrops: []
        })
      ).not.toThrow();
    });

    it('keeps reporting items outside the bed as a bounds conflict', () => {
      const conflict = conflictOf(() =>
        service.validateBatchPlacement({
          bed: seedbed,
          rule,
          items: [
            { itemIndex: 0, position: { x: 61, y: 9 }, vitalRadiusCm: 0 }
          ],
          existingCrops: []
        })
      );

      expect(conflict?.errors?.conflictType).toBe('bounds');
    });
  });
});
