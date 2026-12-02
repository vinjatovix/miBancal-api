import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';

export const ANOMALY_SLUG_MAX_LENGTH = 120;

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class ReminderAnomalySlug {
  private constructor(readonly value: string) {}

  static create(value: string): ReminderAnomalySlug {
    const trimmed = value.trim();

    if (trimmed.length > ANOMALY_SLUG_MAX_LENGTH || !KEBAB_CASE.test(trimmed)) {
      const rule = `must be a kebab-case slug of 1 to ${ANOMALY_SLUG_MAX_LENGTH} characters`;

      throw new InvalidArgumentException(`anomalySlug ${rule}`, {
        anomalySlug: rule
      });
    }

    return new ReminderAnomalySlug(trimmed);
  }
}
