import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import { createUserSessionId, type UserSessionId } from '../UserSessionId.js';
import type { SessionGenerationPrimitives } from './types/SessionGenerationPrimitives.js';

export type SessionOfGeneration = {
  readonly id: UserSessionId;
  readonly generation: number;
};

/**
 * Counts how many times an account closed its sessions at once. A session keeps
 * the number of its sign-in, so raising it closes all of them in one write.
 */
export class SessionGeneration {
  private constructor(
    readonly number: number,
    readonly exemptSessionId?: UserSessionId
  ) {}

  static initial(): SessionGeneration {
    return new SessionGeneration(0);
  }

  static fromPrimitives({
    number,
    exemptSessionId
  }: SessionGenerationPrimitives): SessionGeneration {
    if (!Number.isSafeInteger(number) || number < 1) {
      throw new InvalidArgumentException(
        '<SessionGeneration> number must be a positive integer'
      );
    }

    return new SessionGeneration(
      number,
      exemptSessionId === undefined
        ? undefined
        : createUserSessionId(exemptSessionId)
    );
  }

  next(exemptSessionId?: UserSessionId): SessionGeneration {
    return new SessionGeneration(this.number + 1, exemptSessionId);
  }

  admits({ id, generation }: SessionOfGeneration): boolean {
    return generation === this.number || id === this.exemptSessionId;
  }

  /** Absent for an account that never closed its sessions at once. */
  toPrimitives(): SessionGenerationPrimitives | undefined {
    if (this.number === 0) return undefined;

    return {
      number: this.number,
      ...(this.exemptSessionId !== undefined && {
        exemptSessionId: this.exemptSessionId
      })
    };
  }
}
