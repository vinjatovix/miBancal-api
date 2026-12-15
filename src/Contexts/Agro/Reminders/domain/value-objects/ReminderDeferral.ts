import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';
import { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';

export const DEFERRAL_REASONS = ['rain'] as const;

export type DeferralReason = (typeof DEFERRAL_REASONS)[number];

export type ReminderDeferralPrimitives = {
  originalDate: string;
  reason: DeferralReason;
};

export class ReminderDeferral {
  private constructor(
    readonly originalDate: CalendarDate,
    readonly reason: DeferralReason
  ) {}

  static first(dueDay: CalendarDate, reason: DeferralReason): ReminderDeferral {
    return new ReminderDeferral(dueDay, reason);
  }

  static fromPrimitives(
    primitives: ReminderDeferralPrimitives
  ): ReminderDeferral {
    return new ReminderDeferral(
      CalendarDate.parse(primitives.originalDate, 'deferral.originalDate'),
      requireOneOf(DEFERRAL_REASONS, primitives.reason, 'deferral.reason')
    );
  }

  movedFor(reason: DeferralReason): ReminderDeferral {
    return new ReminderDeferral(this.originalDate, reason);
  }

  toPrimitives(): ReminderDeferralPrimitives {
    return { originalDate: this.originalDate.toString(), reason: this.reason };
  }
}
