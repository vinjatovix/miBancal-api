export type SoilDepth = {
  fromCm: number;
  toCm: number;
};

export type SoilLayer = SoilDepth & {
  mean: number;
};

const isDepthBound = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

export const isValidSoilLayer = (
  layer: Partial<Record<keyof SoilLayer, unknown>>
): layer is SoilLayer =>
  isDepthBound(layer.fromCm) &&
  isDepthBound(layer.toCm) &&
  layer.toCm >= layer.fromCm &&
  typeof layer.mean === 'number' &&
  Number.isFinite(layer.mean);

export const orderSoilLayers = (
  layers: ReadonlyArray<SoilLayer>
): SoilLayer[] => [...layers].sort((a, b) => a.fromCm - b.fromCm);
