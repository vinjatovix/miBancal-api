export interface UserSessionPrimitives {
  id: string;
  userId: string;
  // Generation of the account when it was read at the sign-in.
  generation: number;
  openedAt: Date;
  expiresAt: Date;
  // Absent while the session is open.
  closedAt?: Date;
}
