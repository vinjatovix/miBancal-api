import { existsSync, readFileSync } from 'node:fs';

import { load } from 'js-yaml';

import {
  ALERT_RULES_FILE,
  runUpload,
  type UploadDependencies,
  type UploadFetch
} from '../../scripts/grafanaCloudUpload.js';
import { readHeadings } from '../../scripts/markdownLinks.js';
import { REQUEST_COMPLETED } from '../../src/apps/agroApi/middlewares/requestLogger.js';
import {
  COPY_STORED,
  NOT_COMPARED,
  RECORDS_LOST
} from '../../src/Contexts/Backups/application/index.js';
import { RecordCounts } from '../../src/Contexts/Backups/domain/index.js';
import { EMAIL_SENT } from '../../src/Contexts/shared/infrastructure/mailer/index.js';
import { recordCounts } from '../Contexts/Backups/__fixtures__/copies.js';

type RecordedRequest = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
};

type FakeResponse = { status: number; body: unknown };

const GRAFANA_URL = 'https://agro.grafana.net';
const TOKEN = 'glsa_test-token-never-printed';
const EXISTING_FOLDER_UID = 'agro-folder';
const CREATED_FOLDER_UID = 'new-agro-folder';
const DASHBOARD_FILE = 'docker/grafana/dashboards/agro-metrics.json';
const LOGS_DASHBOARD_FILE = 'docker/grafana/dashboards/agro-logs.json';
const REAL_ALERT_RULES = readFileSync(ALERT_RULES_FILE, 'utf8');

const RULE_GROUP_PATH = `/api/v1/provisioning/folder/${EXISTING_FOLDER_UID}/rule-groups/agro`;

const BACKUPS_RULE_GROUP_PATH = `${RULE_GROUP_PATH}-backups`;
const EMAIL_QUOTA_RULE_GROUP_PATH = `${RULE_GROUP_PATH}-email-quota`;
const RUNBOOK_SECTION =
  /^https:\/\/github\.com\/vinjatovix\/miBancal-api\/blob\/develop\/(docs\/runbooks\/[\w-]+\.md)#(\S+)$/;
// A date, the same in every environment.
const RULE_WITHOUT_ENVIRONMENT = 'agro-backup-check-due';
const SERVER_ERROR_FILTER =
  /http_response_status_code\s*(?:>=\s*500|=~\s*"5\.\.)/;

const buildDashboard = (): Record<string, unknown> => ({
  id: 7,
  uid: 'agro-metrics',
  title: 'Agro · Metrics',
  templating: { list: [{ name: 'prometheus', query: '${prometheus}' }] }
});

const buildAlertRules = (expr: string): string =>
  [
    'apiVersion: 1',
    'groups:',
    '  - orgId: 1',
    '    name: agro',
    '    folder: Agro',
    '    interval: 1m',
    '    rules:',
    '      - uid: agro-test-rule',
    '        title: Test rule',
    '        condition: A',
    '        data:',
    '          - refId: A',
    '            datasourceUid: ${AGRO_PROMETHEUS_UID}',
    '            model:',
    `              expr: ${expr}`,
    '        for: 0s',
    ''
  ].join('\n');

const okResponse = (body: unknown = {}): FakeResponse => ({
  status: 200,
  body
});

const buildHarness = ({
  env = { GRAFANA_CLOUD_URL: GRAFANA_URL, GRAFANA_CLOUD_TOKEN: TOKEN },
  alertRules = REAL_ALERT_RULES,
  folders = [{ uid: EXISTING_FOLDER_UID, title: 'Agro' }],
  respond = (): FakeResponse | undefined => undefined
}: {
  env?: Record<string, string | undefined>;
  alertRules?: string;
  folders?: Array<{ uid: string; title: string }>;
  respond?: (request: RecordedRequest) => FakeResponse | undefined;
} = {}) => {
  const requests: RecordedRequest[] = [];
  const printed: string[] = [];

  const defaultResponse = (request: RecordedRequest): FakeResponse => {
    if (request.method === 'GET') return okResponse(folders);
    if (request.url.endsWith('/api/folders')) {
      return okResponse({ uid: CREATED_FOLDER_UID, title: 'Agro' });
    }
    return okResponse();
  };

  const fetch: UploadFetch = (url, init) => {
    const request: RecordedRequest = {
      url,
      method: init.method,
      headers: init.headers,
      body: init.body === undefined ? undefined : JSON.parse(init.body)
    };
    requests.push(request);
    const response = respond(request) ?? defaultResponse(request);
    return Promise.resolve({
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      json: () => Promise.resolve(response.body)
    });
  };

  const deps: UploadDependencies = {
    fetch,
    env,
    readFile: (file) =>
      Promise.resolve(
        file === ALERT_RULES_FILE
          ? alertRules
          : JSON.stringify(buildDashboard())
      ),
    listDashboardFiles: () => Promise.resolve([DASHBOARD_FILE]),
    print: (line) => {
      printed.push(line);
    }
  };

  const requestTo = (
    method: string,
    path: string
  ): RecordedRequest | undefined =>
    requests.find(
      (request) =>
        request.method === method && request.url === `${GRAFANA_URL}${path}`
    );

  return { deps, requests, printed, requestTo };
};

type UploadedRule = {
  uid: string;
  noDataState?: unknown;
  execErrState?: unknown;
  folderUID?: unknown;
  ruleGroup?: unknown;
  labels?: { severity: string };
  annotations?: { summary: string; runbook_url?: string };
  data: Array<{
    datasourceUid: string;
    relativeTimeRange?: { from: number };
    model: {
      expr: string;
      conditions?: Array<{ evaluator: { type: string; params: number[] } }>;
    };
  }>;
};

type UploadedRuleGroup = {
  title: string;
  interval: number;
  rules: UploadedRule[];
};

type AlertRulesFile = {
  deleteRules?: Array<{ orgId: number; uid: string }>;
};

type LogsDashboard = {
  panels: Array<{ title: string; targets?: Array<{ expr: string }> }>;
};

const uploadedRuleGroup = (
  request: RecordedRequest | undefined
): UploadedRuleGroup => request?.body as UploadedRuleGroup;

const uploadedRules = (requests: readonly RecordedRequest[]): UploadedRule[] =>
  requests
    .filter(({ method }) => method === 'PUT')
    .flatMap((request) => uploadedRuleGroup(request).rules);

const linksToAnExistingSection = ({ annotations }: UploadedRule): boolean => {
  const [, file, section] =
    RUNBOOK_SECTION.exec(annotations?.runbook_url ?? '') ?? [];
  if (file === undefined || !existsSync(file)) return false;

  return readHeadings(readFileSync(file, 'utf8')).some(
    ({ anchor }) => anchor === section
  );
};

const uploadedRealGroup = async (path: string): Promise<UploadedRuleGroup> => {
  const { deps, requestTo } = buildHarness();
  await runUpload(deps);

  return uploadedRuleGroup(requestTo('PUT', path));
};

const uploadedRule = async (
  groupPath: string,
  uid: string
): Promise<UploadedRule | undefined> =>
  (await uploadedRealGroup(groupPath)).rules.find((rule) => rule.uid === uid);

describe('Grafana Cloud upload', () => {
  describe('before any request', () => {
    it.each([
      ['the URL', { GRAFANA_CLOUD_TOKEN: TOKEN }],
      ['the token', { GRAFANA_CLOUD_URL: GRAFANA_URL }],
      [
        'a blank token',
        { GRAFANA_CLOUD_URL: GRAFANA_URL, GRAFANA_CLOUD_TOKEN: ' ' }
      ]
    ])('should exit 1 without %s', async (_case, env) => {
      const { deps, requests, printed } = buildHarness({ env });

      expect(await runUpload(deps)).toBe(1);
      expect(requests).toEqual([]);
      expect(printed.join('\n')).toContain('GRAFANA_CLOUD_TOKEN');
    });

    it('should exit 1 when a placeholder has no Cloud value', async () => {
      const { deps, requests, printed } = buildHarness({
        alertRules: buildAlertRules('up{job="${AGRO_UNKNOWN_JOB}"}')
      });

      expect(await runUpload(deps)).toBe(1);
      expect(requests).toEqual([]);
      expect(printed.join('\n')).toContain('${AGRO_UNKNOWN_JOB}');
    });
  });

  describe('the folder', () => {
    it('should reuse the Agro folder when it exists', async () => {
      const { deps, requestTo } = buildHarness();

      expect(await runUpload(deps)).toBe(0);

      expect(requestTo('POST', '/api/folders')).toBeUndefined();
      expect(requestTo('PUT', RULE_GROUP_PATH)).toBeDefined();
    });

    it('should create the Agro folder when it is missing', async () => {
      const { deps, requestTo } = buildHarness({
        folders: [{ uid: 'other', title: 'Other' }]
      });

      expect(await runUpload(deps)).toBe(0);

      expect(requestTo('POST', '/api/folders')?.body).toEqual({
        title: 'Agro'
      });
      expect(
        requestTo(
          'PUT',
          `/api/v1/provisioning/folder/${CREATED_FOLDER_UID}/rule-groups/agro`
        )
      ).toBeDefined();
    });
  });

  describe('the dashboards', () => {
    it('should overwrite each dashboard in the Agro folder', async () => {
      const { deps, requestTo } = buildHarness();

      await runUpload(deps);

      expect(requestTo('POST', '/api/dashboards/db')?.body).toEqual({
        dashboard: { ...buildDashboard(), id: null },
        folderUid: EXISTING_FOLDER_UID,
        overwrite: true
      });
    });
  });

  describe('the logs dashboard of the repository', () => {
    it('should count in the emails panel the text that the mailer logs', () => {
      const { panels } = JSON.parse(
        readFileSync(LOGS_DASHBOARD_FILE, 'utf8')
      ) as LogsDashboard;

      const panel = panels.find(({ title }) => title === 'Emails sent');

      expect(panel?.targets?.[0]?.expr).toBe(
        `sum(count_over_time({deployment_environment_name="$environment", service_name="agro-api"} |= "${EMAIL_SENT}" [$__auto]))`
      );
    });
  });

  describe('the alert rules', () => {
    it('should upload each group with provenance disabled, so the UI can still edit it', async () => {
      const { deps, requestTo } = buildHarness();

      await runUpload(deps);

      expect(requestTo('PUT', RULE_GROUP_PATH)?.headers).toMatchObject({
        'X-Disable-Provenance': 'true'
      });
    });

    it('should send the rule-group API shape, not the provisioning file shape', async () => {
      const { deps, requestTo } = buildHarness({
        alertRules: buildAlertRules('up{deployment_environment_name="prod"}')
      });

      await runUpload(deps);

      const group = uploadedRuleGroup(requestTo('PUT', RULE_GROUP_PATH));
      expect(group).toMatchObject({ title: 'agro', interval: 60 });
      expect(group).not.toHaveProperty('name');
      expect(group.rules).toEqual([
        expect.objectContaining({
          uid: 'agro-test-rule',
          folderUID: EXISTING_FOLDER_UID,
          ruleGroup: 'agro'
        })
      ]);
    });

    it('should render the Cloud environment and datasources into the repository rules', async () => {
      const { deps, requestTo } = buildHarness();

      await runUpload(deps);

      const { rules } = uploadedRuleGroup(requestTo('PUT', RULE_GROUP_PATH));
      const datasources = new Set(
        rules.map((rule) => rule.data[0]?.datasourceUid)
      );
      expect(datasources).toEqual(
        new Set(['grafanacloud-prom', 'grafanacloud-logs'])
      );
      expect(JSON.stringify(rules)).not.toContain('${AGRO_');
      expect(JSON.stringify(rules)).not.toContain(
        String.raw`deployment_environment_name=\"local\"`
      );
    });

    it('should keep every repository rule on the production environment, except the reminder of a date', async () => {
      const { deps, requests } = buildHarness();

      await runUpload(deps);

      const rulesWithoutFilter = uploadedRules(requests).filter(
        (rule) =>
          !rule.data[0]?.model.expr.includes(
            'deployment_environment_name="prod"'
          )
      );
      expect(rulesWithoutFilter.map(({ uid }) => uid)).toEqual([
        RULE_WITHOUT_ENVIRONMENT
      ]);
    });

    it('should link every repository rule to a section that exists in its runbook', async () => {
      const { deps, requests } = buildHarness();

      await runUpload(deps);

      const rulesWithBrokenLink = uploadedRules(requests).filter(
        (rule) => !linksToAnExistingSection(rule)
      );
      expect(rulesWithBrokenLink.map(({ uid }) => uid)).toEqual([]);
    });

    it.each([
      ['agro-backup-missing', COPY_STORED],
      ['agro-backup-lost-records', RECORDS_LOST],
      ['agro-backup-not-compared', NOT_COMPARED]
    ])(
      'should look in %s for the text that the backup logs',
      async (uid, text) => {
        const rule = await uploadedRule(BACKUPS_RULE_GROUP_PATH, uid);

        expect(rule?.data[0]?.model.expr).toContain(
          `service_name="database-backup"} |= "${text}"`
        );
      }
    );

    it.each([
      ['agro-backup-missing', 'lt', 1],
      ['agro-backup-lost-records', 'gt', 0],
      ['agro-backup-not-compared', 'gt', 0],
      ['agro-backup-check-due', 'gt', 0]
    ])('should fire %s when its value is %s %i', async (uid, type, limit) => {
      const rule = await uploadedRule(BACKUPS_RULE_GROUP_PATH, uid);

      expect(rule?.data.at(-1)?.model.conditions).toEqual([
        { evaluator: { type, params: [limit] } }
      ]);
    });

    it('should look for a stored copy in the last 26 hours', async () => {
      const rule = await uploadedRule(
        BACKUPS_RULE_GROUP_PATH,
        'agro-backup-missing'
      );

      expect(rule?.data[0]?.model.expr).toContain('[26h]');
      expect(rule?.data[0]?.relativeTimeRange?.from).toBe(26 * 60 * 60);
    });

    it('should name the lost records with the fields that the backup logs', async () => {
      const [loss] = RecordCounts.fromPrimitives(
        recordCounts({ beds: 0 })
      ).lossesSince(RecordCounts.fromPrimitives(recordCounts()));
      const fields = Object.keys(loss ?? {});

      const rule = await uploadedRule(
        BACKUPS_RULE_GROUP_PATH,
        'agro-backup-lost-records'
      );

      expect(rule?.data[0]?.model.expr).toContain(
        `sum by (${fields.join(', ')})`
      );
      expect(fields).toHaveLength(3);
      for (const field of fields) {
        expect(rule?.annotations?.summary).toContain(`{{ .Labels.${field} }}`);
      }
    });

    it('should remind of the restore check on day 15 of every third month at 09:00 UTC', async () => {
      const rule = await uploadedRule(
        BACKUPS_RULE_GROUP_PATH,
        'agro-backup-check-due'
      );

      const expr = rule?.data[0]?.model.expr;
      expect(expr).toContain('month() % 3 == 0');
      expect(expr).toContain('day_of_month() == 15');
      expect(expr).toContain('hour() == 9');
    });

    it('should treat the silence of the backup process as a missing copy', async () => {
      const { deps, requestTo } = buildHarness();

      await runUpload(deps);

      const { interval, rules } = uploadedRuleGroup(
        requestTo('PUT', BACKUPS_RULE_GROUP_PATH)
      );
      const missing = rules.find(({ uid }) => uid === 'agro-backup-missing');
      expect(interval).toBe(300);
      expect(missing?.data[0]?.model.expr).toContain('or vector(0)');
      expect(missing?.noDataState).toBe('Alerting');
    });

    describe('a Kafka that the consumer worker cannot reach', () => {
      const uploadedKafkaRule = (): Promise<UploadedRule | undefined> =>
        uploadedRule(RULE_GROUP_PATH, 'agro-kafka-unreachable');

      it('should read the highest age of the last 10 minutes, so that a restart does not resolve it', async () => {
        const [query] = (await uploadedKafkaRule())?.data ?? [];

        expect(query?.model.expr).toBe(
          'max by (job) (max_over_time(agro_dependency_heartbeat_age_seconds{agro_dependency="kafka",deployment_environment_name="prod"}[10m]))'
        );
        expect(query?.relativeTimeRange?.from).toBe(600);
      });

      it('should fire after one minute above 120 seconds, and not without data', async () => {
        const rule = await uploadedKafkaRule();

        expect(rule).toMatchObject({
          for: '1m',
          noDataState: 'OK',
          labels: { severity: 'critical' }
        });
        expect(rule?.data.at(-1)?.model.conditions).toEqual([
          { evaluator: { type: 'gt', params: [120] } }
        ]);
      });

      it('should link to its steps in the production runbook', async () => {
        const rule = await uploadedKafkaRule();

        expect(rule?.annotations?.runbook_url).toMatch(
          /production-observability\.md#kafka-unreachable$/
        );
      });

      it('should leave a worker that no longer runs to the rule of its silence for 15 minutes', async () => {
        const rule = await uploadedRule(
          RULE_GROUP_PATH,
          'agro-consumer-worker-silent'
        );

        expect(rule?.data[0]?.model.expr).toBe(
          'absent_over_time(agro_dependency_heartbeat_age_seconds{deployment_environment_name="prod",job="consumer-worker",agro_dependency="mongodb"}[15m])'
        );
        expect(rule?.data[0]?.relativeTimeRange?.from).toBe(900);
      });
    });

    describe('an API that sends no data', () => {
      const uploadedSilenceRule = (): Promise<UploadedRule | undefined> =>
        uploadedRule(RULE_GROUP_PATH, 'agro-api-silent');

      it('should look for the database heartbeat of the API, which needs no requests, over 15 minutes', async () => {
        const [query] = (await uploadedSilenceRule())?.data ?? [];

        expect(query?.model.expr).toBe(
          'absent_over_time(agro_dependency_heartbeat_age_seconds{deployment_environment_name="prod",job="agro-api",agro_dependency="mongodb"}[15m])'
        );
        expect(query?.relativeTimeRange?.from).toBe(900);
      });

      it('should fire at the first evaluation without the heartbeat, as critical', async () => {
        const rule = await uploadedSilenceRule();

        expect(rule).toMatchObject({
          for: '0s',
          noDataState: 'OK',
          execErrState: 'Error',
          labels: { severity: 'critical' }
        });
        expect(rule?.data.at(-1)?.model.conditions).toEqual([
          { evaluator: { type: 'gt', params: [0] } }
        ]);
      });

      it('should link to its steps in the production runbook', async () => {
        const rule = await uploadedSilenceRule();

        expect(rule?.annotations?.runbook_url).toMatch(
          /production-observability\.md#api-stopped-sending-data$/
        );
      });
    });

    describe('server errors of the API', () => {
      const uploadedServerErrorsRule = (): Promise<UploadedRule | undefined> =>
        uploadedRule(RULE_GROUP_PATH, 'agro-api-server-errors');

      it('should count the answered requests that the API logs with a 5xx over 15 minutes, all routes together', async () => {
        const [query] = (await uploadedServerErrorsRule())?.data ?? [];

        expect(query?.model).toMatchObject({
          expr: `sum(count_over_time({deployment_environment_name="prod", service_name="agro-api"} |= "${REQUEST_COMPLETED}" | http_response_status_code >= 500 [15m]))`,
          queryType: 'instant'
        });
        expect(query?.relativeTimeRange?.from).toBe(900);
      });

      it('should fire at the first evaluation that counts 3 errors, as a warning', async () => {
        const rule = await uploadedServerErrorsRule();

        expect(rule).toMatchObject({
          for: '0s',
          noDataState: 'OK',
          execErrState: 'Error',
          labels: { severity: 'warning' }
        });
        expect(rule?.data.at(-1)?.model.conditions).toEqual([
          { evaluator: { type: 'gt', params: [2] } }
        ]);
      });

      it('should link to its steps in the production runbook', async () => {
        const rule = await uploadedServerErrorsRule();

        expect(rule?.annotations?.runbook_url).toMatch(
          /production-observability\.md#3-api-5xx-responses-in-15-minutes$/
        );
      });

      it('should be the only rule about server errors, so that one burst raises one alert', async () => {
        const { deps, requests } = buildHarness();

        await runUpload(deps);

        const serverErrorRules = uploadedRules(requests).filter((rule) =>
          SERVER_ERROR_FILTER.test(rule.data[0]?.model.expr ?? '')
        );
        expect(serverErrorRules.map(({ uid }) => uid)).toEqual([
          'agro-api-server-errors'
        ]);
      });

      it('should remove the percentage rule from a local Grafana that already holds it', () => {
        const { deleteRules } = load(REAL_ALERT_RULES) as AlertRulesFile;

        expect(deleteRules).toEqual([{ orgId: 1, uid: 'agro-api-5xx-ratio' }]);
      });
    });

    describe('the daily email quota', () => {
      const uploadedEmailRule = (): Promise<UploadedRule | undefined> =>
        uploadedRule(EMAIL_QUOTA_RULE_GROUP_PATH, 'agro-daily-email-quota');

      it('should count the text that the mailer logs over the last 24 hours, and zero when there is none', async () => {
        const [query] = (await uploadedEmailRule())?.data ?? [];

        expect(query?.model.expr).toBe(
          `sum(count_over_time({deployment_environment_name="prod", service_name="agro-api"} |= "${EMAIL_SENT}" [24h])) or vector(0)`
        );
        expect(query?.relativeTimeRange?.from).toBe(24 * 60 * 60);
      });

      it('should fire at the first evaluation that counts more than 50 emails', async () => {
        const rule = await uploadedEmailRule();

        expect(rule).toMatchObject({
          condition: 'C',
          for: '0s',
          data: [
            { model: { refId: 'A', queryType: 'instant' } },
            {
              model: {
                refId: 'B',
                type: 'reduce',
                expression: 'A',
                reducer: 'last'
              }
            },
            {
              model: {
                refId: 'C',
                type: 'threshold',
                expression: 'B',
                conditions: [{ evaluator: { type: 'gt', params: [50] } }]
              }
            }
          ]
        });
      });

      it('should stay normal without data and report a failed query as an error', async () => {
        const rule = await uploadedEmailRule();

        expect(rule?.noDataState).toBe('OK');
        expect(rule?.execErrState).toBe('Error');
      });

      it('should evaluate every 10 minutes', async () => {
        const { interval } = await uploadedRealGroup(
          EMAIL_QUOTA_RULE_GROUP_PATH
        );

        expect(interval).toBe(600);
      });

      it('should warn and link to its steps in the production runbook', async () => {
        const rule = await uploadedEmailRule();

        expect(rule?.labels?.severity).toBe('warning');
        expect(rule?.annotations?.runbook_url).toMatch(
          /production-observability\.md#emails-sent-above-50-in-24-hours$/
        );
      });
    });
  });

  describe('the output', () => {
    it('should print one line per item and never the token', async () => {
      const { deps, printed } = buildHarness();

      expect(await runUpload(deps)).toBe(0);

      expect(printed).toEqual([
        expect.stringContaining('Folder Agro'),
        expect.stringContaining(DASHBOARD_FILE),
        expect.stringContaining('Rule group agro:'),
        expect.stringContaining('Rule group agro-backups:'),
        expect.stringContaining('Rule group agro-email-quota:')
      ]);
      expect(printed.join('\n')).not.toContain(TOKEN);
    });

    it('should accept the stack URL with a trailing slash', async () => {
      const { deps, requestTo } = buildHarness({
        env: {
          GRAFANA_CLOUD_URL: `${GRAFANA_URL}//`,
          GRAFANA_CLOUD_TOKEN: TOKEN
        }
      });

      expect(await runUpload(deps)).toBe(0);
      expect(requestTo('PUT', RULE_GROUP_PATH)).toBeDefined();
    });

    it('should authenticate every request with the token', async () => {
      const { deps, requests } = buildHarness();

      await runUpload(deps);

      expect(
        requests.every(
          (request) => request.headers.Authorization === `Bearer ${TOKEN}`
        )
      ).toBe(true);
    });

    it('should exit 1 on the first failed request, naming the item and the status', async () => {
      const { deps, requests, printed } = buildHarness({
        respond: (request) =>
          request.url.endsWith('/api/dashboards/db')
            ? { status: 403, body: { message: 'forbidden' } }
            : undefined
      });

      expect(await runUpload(deps)).toBe(1);

      expect(requests.some((request) => request.method === 'PUT')).toBe(false);
      expect(printed.at(-1)).toEqual(
        expect.stringContaining(`Dashboard ${DASHBOARD_FILE}`)
      );
      expect(printed.at(-1)).toEqual(expect.stringContaining('403'));
      expect(printed.join('\n')).not.toContain(TOKEN);
    });
  });
});
