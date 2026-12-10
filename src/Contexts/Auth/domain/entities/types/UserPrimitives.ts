import type { MetadataPrimitives } from '../../../../shared/domain/MetadataPrimitives.js';
import type { EmailTokenPrimitives } from '../../value-objects/types/EmailTokenPrimitives.js';
import type { TermsAcceptancePrimitives } from '../../value-objects/types/TermsAcceptancePrimitives.js';
import type { UserAuthMethodPrimitives } from '../../value-objects/types/UserAuthMethodPrimitives.js';

export interface UserPrimitives {
  id: string;
  email: string;
  username: string;
  password?: string;
  emailValidated: boolean;
  authMethods: UserAuthMethodPrimitives[];
  // Absent, never `[]`, when the account holds no token.
  emailTokens?: EmailTokenPrimitives[];
  roles: string[];
  metadata: MetadataPrimitives;
  // Absent on accounts created before sign-up recorded the accepted terms.
  termsAcceptance?: TermsAcceptancePrimitives;
  // Stored only once the owner asks for the deletion; absent otherwise.
  deletionRequestedAt?: Date;
  // Optimistic-concurrency counter. Absent on documents stored before this
  // field existed; read as 0. Never set from client input.
  version?: number;
}
