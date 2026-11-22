import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';

const THERMAL_PATH = 'phenology.thermal';

const THERMAL_TEXT_MAX_LENGTH = 2000;

export function rejectThermalField(field: string, reason: string): never {
  const path = `${THERMAL_PATH}.${field}`;
  throw new InvalidArgumentException(`${path} ${reason}`, { [path]: reason });
}

export function thermalText(value: string, field: string): string {
  const trimmed = value.trim();
  if (!trimmed) rejectThermalField(field, 'cannot be blank');
  if (trimmed.length > THERMAL_TEXT_MAX_LENGTH) {
    rejectThermalField(
      field,
      `cannot exceed ${THERMAL_TEXT_MAX_LENGTH} characters`
    );
  }
  return trimmed;
}
