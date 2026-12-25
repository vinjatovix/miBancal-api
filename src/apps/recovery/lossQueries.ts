const DAY_MS = 24 * 60 * 60 * 1000;
const LOG_RETENTION_DAYS = 14;
const API_LOGS =
  '{deployment_environment_name="prod", service_name="agro-api"}';

export type LossQuery = { question: string; query: string };

/** Each one finds changes that a restored database lost. */
export const LOSS_QUERIES: readonly LossQuery[] = [
  {
    question: 'Deletion requests (userId)',
    query: `${API_LOGS} |= "Account deletion requested"`
  },
  {
    question: 'Password changes (userId)',
    query: `${API_LOGS} |~ "Password (updated|reset)"`
  },
  {
    question: 'Role changes (targetUserId)',
    query: `${API_LOGS} |= "User roles changed"`
  },
  {
    question: 'Accesses to shared locations (locationId and editorId)',
    query: `${API_LOGS} |~ "Location access (granted|revoked|left)"`
  }
];

export const lossQueryLines = (copyCreatedAt: Date, now: Date): string[] => {
  const isOlderThanLogs =
    now.getTime() - copyCreatedAt.getTime() > LOG_RETENTION_DAYS * DAY_MS;

  return [
    'Changes made after the copy are lost. Before you open the application, run these queries in Grafana (Explore, Loki).',
    `Start of the time range, in UTC: ${copyCreatedAt.toISOString()}`,
    ...LOSS_QUERIES.flatMap(({ question, query }) => [
      '',
      `${question}:`,
      query
    ]),
    ...(isOlderThanLogs
      ? [
          '',
          `WARNING: the copy is more than ${LOG_RETENTION_DAYS} days old and the logs do not reach that date. Follow the section of the guide about old copies.`
        ]
      : [])
  ];
};
