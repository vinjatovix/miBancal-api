import type {
  DegreeDayProjection,
  ProjectionUnavailableReason
} from './DegreeDayProjection.js';

export type DegreeDayProjectionPrimitives =
  | { kind: 'forecast'; expectedAt: string }
  | { kind: 'typicalRange'; earliestAt: string; latestAt: string }
  | { kind: 'typicalRange'; earliestAt: string; latestAfter: string }
  | { kind: 'unavailable'; reason: ProjectionUnavailableReason };

export const oneDecimal = (value: number): number =>
  Math.round(value * 10) / 10;

export const projectionToPrimitives = (
  projection: DegreeDayProjection
): DegreeDayProjectionPrimitives => {
  switch (projection.kind) {
    case 'forecast':
      return { kind: 'forecast', expectedAt: projection.expectedAt.toString() };
    case 'unavailable':
      return { kind: 'unavailable', reason: projection.reason };
    case 'typicalRange':
      return 'latestAt' in projection
        ? {
            kind: 'typicalRange',
            earliestAt: projection.earliestAt.toString(),
            latestAt: projection.latestAt.toString()
          }
        : {
            kind: 'typicalRange',
            earliestAt: projection.earliestAt.toString(),
            latestAfter: projection.latestAfter.toString()
          };
  }
};
