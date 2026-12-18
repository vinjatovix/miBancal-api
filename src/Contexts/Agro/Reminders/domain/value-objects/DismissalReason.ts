import { boundedText } from '../../../../../shared/domain/utils/boundedText.js';

export const DISMISSAL_REASON_MAX_LENGTH = 200;

export class DismissalReason {
  private constructor(readonly value: string) {}

  static create(value: string): DismissalReason {
    return new DismissalReason(
      boundedText(value, 'dismissedReason', DISMISSAL_REASON_MAX_LENGTH)
    );
  }
}
