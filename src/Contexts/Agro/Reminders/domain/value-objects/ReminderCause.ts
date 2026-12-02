import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';
import { createReminderId, type ReminderId } from '../ReminderId.js';

export const CAUSE_KINDS = ['anomalyRisk', 'followUp'] as const;

export type CauseKind = (typeof CAUSE_KINDS)[number];

export const OUTLOOK_ENTRIES = [
  'emergenceWindow',
  'favourableConditions'
] as const;

export type OutlookEntry = (typeof OUTLOOK_ENTRIES)[number];

export type ReminderCausePrimitives =
  | { kind: 'anomalyRisk'; outlookEntry: OutlookEntry }
  | { kind: 'followUp'; previousReminderId: string };

type CauseState =
  | { kind: 'anomalyRisk'; outlookEntry: OutlookEntry }
  | { kind: 'followUp'; previousReminderId: ReminderId };

export class ReminderCause {
  private constructor(private readonly state: CauseState) {}

  static anomalyRisk(outlookEntry: OutlookEntry): ReminderCause {
    return new ReminderCause({ kind: 'anomalyRisk', outlookEntry });
  }

  // The previous reminder may be gone: reminders are deleted for good.
  static followUp(previousReminderId: ReminderId): ReminderCause {
    return new ReminderCause({ kind: 'followUp', previousReminderId });
  }

  static fromPrimitives(primitives: ReminderCausePrimitives): ReminderCause {
    requireOneOf(CAUSE_KINDS, primitives.kind, 'cause.kind');

    switch (primitives.kind) {
      case 'anomalyRisk':
        return ReminderCause.anomalyRisk(
          requireOneOf(
            OUTLOOK_ENTRIES,
            primitives.outlookEntry,
            'cause.outlookEntry'
          )
        );
      case 'followUp':
        return ReminderCause.followUp(
          createReminderId(primitives.previousReminderId)
        );
    }
  }

  get kind(): CauseKind {
    return this.state.kind;
  }

  get needsAnomalySlug(): boolean {
    return this.state.kind === 'anomalyRisk';
  }

  toPrimitives(): ReminderCausePrimitives {
    switch (this.state.kind) {
      case 'anomalyRisk':
        return { kind: 'anomalyRisk', outlookEntry: this.state.outlookEntry };
      case 'followUp':
        return {
          kind: 'followUp',
          previousReminderId: this.state.previousReminderId
        };
    }
  }
}
