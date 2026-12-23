import type { InvitationQuotaRepository } from '../../../../../src/Contexts/Agro/LocationSharing/domain/repositories/interfaces/InvitationQuotaRepository.js';
import {
  INVITATION_REQUEST_WINDOW_HOURS,
  INVITATION_REQUESTS_PER_WINDOW
} from '../../../../../src/Contexts/Agro/LocationSharing/domain/sharingLimits.js';

const WINDOW_MS = INVITATION_REQUEST_WINDOW_HOURS * 60 * 60 * 1000;

export class InvitationQuotaRepositoryMock implements InvitationQuotaRepository {
  private readonly requests = new Map<string, Date[]>();

  admitRequest(accountId: string, at: Date): Promise<boolean> {
    const recent = this.requestsOf(accountId).filter(
      (request) => at.getTime() - request.getTime() < WINDOW_MS
    );
    if (recent.length >= INVITATION_REQUESTS_PER_WINDOW) {
      return Promise.resolve(false);
    }

    this.requests.set(accountId, [at, ...recent]);
    return Promise.resolve(true);
  }

  requestsOf(accountId: string): Date[] {
    return this.requests.get(accountId) ?? [];
  }
}
