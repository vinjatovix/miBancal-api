import { readFileSync } from 'node:fs';

import {
  ALERT_RULES_FILE,
  runUpload,
  type UploadDependencies,
  type UploadFetch
} from '../../scripts/grafanaCloudUpload.js';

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
const REAL_ALERT_RULES = readFileSync(ALERT_RULES_FILE, 'utf8');

const RULE_GROUP_PATH = `/api/v1/provisioning/folder/${EXISTING_FOLDER_UID}/rule-groups/agro`;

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
  folderUID?: unknown;
  ruleGroup?: unknown;
  data: Array<{ datasourceUid: string; model: { expr: string } }>;
};

type UploadedRuleGroup = {
  title: string;
  interval: number;
  rules: UploadedRule[];
};

const uploadedRuleGroup = (
  request: RecordedRequest | undefined
): UploadedRuleGroup => request?.body as UploadedRuleGroup;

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
        'deployment_environment_name=\\"local\\"'
      );
    });

    it('should keep every repository rule on the production environment', async () => {
      const { deps, requestTo } = buildHarness();

      await runUpload(deps);

      const { rules } = uploadedRuleGroup(requestTo('PUT', RULE_GROUP_PATH));
      const rulesWithoutFilter = rules.filter(
        (rule) =>
          !rule.data[0]?.model.expr.includes(
            'deployment_environment_name="prod"'
          )
      );
      expect(rulesWithoutFilter).toEqual([]);
    });
  });

  describe('the output', () => {
    it('should print one line per item and never the token', async () => {
      const { deps, printed } = buildHarness();

      expect(await runUpload(deps)).toBe(0);

      expect(printed).toEqual([
        expect.stringContaining('Folder Agro'),
        expect.stringContaining(DASHBOARD_FILE),
        expect.stringContaining('Rule group agro')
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
