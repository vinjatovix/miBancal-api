export interface SessionGenerationPrimitives {
  number: number;
  // Stored only after a password change, for the session that made it.
  exemptSessionId?: string;
}
