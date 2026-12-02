import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import {
  REMINDER_ORIGINS,
  type ReminderOrigin
} from '../entities/types/ReminderOrigin.js';
import { ReminderAnomalySlug } from './ReminderAnomalySlug.js';
import {
  ReminderCause,
  type ReminderCausePrimitives
} from './ReminderCause.js';

export type ReminderProvenancePrimitives = {
  origin: ReminderOrigin;
  cause?: ReminderCausePrimitives;
  anomalySlug?: string;
};

const reject = (field: string, rule: string): never => {
  throw new InvalidArgumentException(`${field} ${rule}`, { [field]: rule });
};

export class ReminderProvenance {
  private constructor(
    readonly origin: ReminderOrigin,
    readonly cause: ReminderCause | undefined,
    readonly anomalySlug: ReminderAnomalySlug | undefined
  ) {}

  static user(anomalySlug?: ReminderAnomalySlug): ReminderProvenance {
    return new ReminderProvenance('user', undefined, anomalySlug);
  }

  static system(
    cause: ReminderCause,
    anomalySlug?: ReminderAnomalySlug
  ): ReminderProvenance {
    if (cause.needsAnomalySlug && anomalySlug === undefined) {
      reject('anomalySlug', `is required when the cause is ${cause.kind}`);
    }

    return new ReminderProvenance('system', cause, anomalySlug);
  }

  static fromPrimitives(
    primitives: ReminderProvenancePrimitives
  ): ReminderProvenance {
    const origin = requireOneOf(REMINDER_ORIGINS, primitives.origin, 'origin');
    const anomalySlug =
      primitives.anomalySlug === undefined
        ? undefined
        : ReminderAnomalySlug.create(primitives.anomalySlug);

    if (origin === 'user') {
      return ReminderProvenance.storedUser(primitives, anomalySlug);
    }

    return ReminderProvenance.storedSystem(primitives, anomalySlug);
  }

  private static storedUser(
    primitives: ReminderProvenancePrimitives,
    anomalySlug: ReminderAnomalySlug | undefined
  ): ReminderProvenance {
    if (primitives.cause !== undefined) {
      reject('cause', 'must be absent when the origin is user');
    }

    return ReminderProvenance.user(anomalySlug);
  }

  private static storedSystem(
    primitives: ReminderProvenancePrimitives,
    anomalySlug: ReminderAnomalySlug | undefined
  ): ReminderProvenance {
    if (primitives.cause === undefined) {
      return reject('cause', 'is required when the origin is system');
    }

    return ReminderProvenance.system(
      ReminderCause.fromPrimitives(primitives.cause),
      anomalySlug
    );
  }

  get locksType(): boolean {
    return this.origin === 'system' || this.anomalySlug !== undefined;
  }

  toPrimitives(): ReminderProvenancePrimitives {
    return {
      origin: this.origin,
      ...(this.cause !== undefined && { cause: this.cause.toPrimitives() }),
      ...(this.anomalySlug !== undefined && {
        anomalySlug: this.anomalySlug.value
      })
    };
  }
}
