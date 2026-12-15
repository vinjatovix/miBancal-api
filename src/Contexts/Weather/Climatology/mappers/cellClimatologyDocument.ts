import { CellClimatology } from '../domain/index.js';
import type { MongoClimatologyDocument } from '../infrastructure/persistence/types/MongoClimatologyDocument.js';

export const toCellClimatologyDocument = (
  climatology: CellClimatology
): MongoClimatologyDocument => {
  const { cell, period, computedAt, days } = climatology.toPrimitives();
  return {
    _id: cell,
    period: { from: period.from, to: period.to },
    computedAt,
    days: days.map(({ month, day, min, max }) => ({ month, day, min, max }))
  };
};

export const fromCellClimatologyDocument = ({
  _id,
  period,
  computedAt,
  days
}: MongoClimatologyDocument): CellClimatology =>
  CellClimatology.fromPrimitives({
    cell: _id,
    period: { from: period.from, to: period.to },
    computedAt,
    days: days.map(({ month, day, min, max }) => ({ month, day, min, max }))
  });
