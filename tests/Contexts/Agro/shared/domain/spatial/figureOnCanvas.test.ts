import { figureOnCanvas } from '../../../../../../src/Contexts/Agro/shared/domain/spatial/figureOnCanvas.js';
import { Vector2D } from '../../../../../../src/Contexts/Agro/shared/domain/spatial/Vector2D.js';

describe('figureOnCanvas', () => {
  it('rotates a rectangle around its top-left corner', () => {
    const figure = figureOnCanvas(
      { kind: 'rectangle' },
      20,
      10,
      { x: 100, y: 50 },
      90
    );

    expect(figure).toEqual({
      kind: 'polygon',
      vertices: [
        new Vector2D(100, 50),
        new Vector2D(100, 70),
        new Vector2D(90, 70),
        new Vector2D(90, 50)
      ]
    });
  });

  it('centres a circle at half its size whatever its rotation', () => {
    const figure = figureOnCanvas(
      { kind: 'circle' },
      40,
      40,
      { x: 100, y: 50 },
      90
    );

    expect(figure).toEqual({
      kind: 'circle',
      center: new Vector2D(120, 70),
      radius: 20
    });
  });
});
