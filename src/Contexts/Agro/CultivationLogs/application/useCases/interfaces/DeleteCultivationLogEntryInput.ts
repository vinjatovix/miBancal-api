export type DeleteCultivationLogEntryInput = {
  id: string;
  userId: string;
  username: string;
  /** Also reopens the reminders that the entry closed. */
  reopenReminders?: boolean;
};
