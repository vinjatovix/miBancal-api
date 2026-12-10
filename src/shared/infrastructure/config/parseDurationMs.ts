import { createError } from '../../errors/index.js';

const UNIT_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000
} as const;

const DURATION = /^([1-9]\d*)([smhd])$/;

type DurationUnit = keyof typeof UNIT_MS;

const isDurationUnit = (unit: string | undefined): unit is DurationUnit =>
  unit !== undefined && Object.hasOwn(UNIT_MS, unit);

/**
 * Reads a lifetime written as a positive integer followed by `s`, `m`, `h` or
 * `d`, the subset every process reads the same way (`jsonwebtoken` included).
 */
export const parseDurationMs = (variable: string, value: string): number => {
  const match = DURATION.exec(value);
  const amount = match?.[1];
  const unit = match?.[2];

  if (amount === undefined || !isDurationUnit(unit)) {
    throw createError.internal(
      `${variable} must be a positive integer followed by s, m, h or d, received "${value}"`
    );
  }

  return Number(amount) * UNIT_MS[unit];
};
