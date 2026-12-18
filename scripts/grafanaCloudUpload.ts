import { load } from 'js-yaml';

import { createError } from '../src/shared/errors/index.js';

export const DASHBOARDS_DIRECTORY = 'docker/grafana/dashboards';
export const ALERT_RULES_FILE = 'docker/grafana/alerting/agro-alerts.yaml';
export const GRAFANA_FOLDER_TITLE = 'Agro';

export const LOCAL_ENVIRONMENT_MATCHER = 'deployment_environment_name="local"';
export const CLOUD_ENVIRONMENT_MATCHER = 'deployment_environment_name="prod"';

export const CLOUD_PLACEHOLDER_VALUES: Readonly<Record<string, string>> = {
  AGRO_PROMETHEUS_UID: 'grafanacloud-prom',
  AGRO_LOKI_UID: 'grafanacloud-logs'
};

const PLACEHOLDER = /\$\{([A-Z][A-Z0-9_]*)\}/g;
const DURATION = /^(\d+)([smh])$/;
const SECONDS_PER_UNIT: Readonly<Record<string, number>> = {
  s: 1,
  m: 60,
  h: 3600
};

export type UploadFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string }
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export type UploadDependencies = {
  fetch: UploadFetch;
  env: Readonly<Record<string, string | undefined>>;
  readFile: (path: string) => Promise<string>;
  listDashboardFiles: () => Promise<string[]>;
  print: (line: string) => void;
};

type GrafanaTarget = { baseUrl: string; token: string };

type ProvisioningRule = Record<string, unknown>;

type ProvisioningGroup = {
  name: string;
  interval: string;
  rules: ProvisioningRule[];
};

type RuleGroupBody = {
  title: string;
  interval: number;
  rules: ProvisioningRule[];
};

type Dashboard = { title?: unknown } & Record<string, unknown>;

type FolderSummary = { uid: string; title: string };

const withoutTrailingSlashes = (url: string): string => {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end -= 1;
  return url.slice(0, end);
};

const readTarget = (env: UploadDependencies['env']): GrafanaTarget => {
  const baseUrl = env.GRAFANA_CLOUD_URL?.trim();
  const token = env.GRAFANA_CLOUD_TOKEN?.trim();
  if (!baseUrl || !token) {
    throw createError.internal(
      'GRAFANA_CLOUD_URL and GRAFANA_CLOUD_TOKEN must be set in the environment or in .env'
    );
  }
  return { baseUrl: withoutTrailingSlashes(baseUrl), token };
};

export const renderPlaceholders = (source: string): string =>
  source.replaceAll(
    PLACEHOLDER,
    (match, name: string) => CLOUD_PLACEHOLDER_VALUES[name] ?? match
  );

const refuseUnresolvedPlaceholders = (file: string, rendered: string): void => {
  const leftover = [...rendered.matchAll(PLACEHOLDER)].map(
    ([placeholder]) => placeholder
  );
  if (leftover.length > 0) {
    throw createError.internal(
      `${file} has placeholders without a Cloud value: ${leftover.join(', ')}`
    );
  }
};

const durationInSeconds = (duration: string): number => {
  const [, amount, unit] = DURATION.exec(duration) ?? [];
  const secondsPerUnit =
    unit === undefined ? undefined : SECONDS_PER_UNIT[unit];
  if (amount === undefined || secondsPerUnit === undefined) {
    throw createError.internal(
      `Rule group interval "${duration}" is not a duration in s, m or h`
    );
  }
  return Number(amount) * secondsPerUnit;
};

const isProvisioningGroup = (value: unknown): value is ProvisioningGroup =>
  typeof value === 'object' &&
  value !== null &&
  typeof Reflect.get(value, 'name') === 'string' &&
  typeof Reflect.get(value, 'interval') === 'string' &&
  Array.isArray(Reflect.get(value, 'rules'));

const parseRuleGroups = (rendered: string): ProvisioningGroup[] => {
  const document = load(rendered);
  const groups: unknown =
    typeof document === 'object' && document !== null
      ? Reflect.get(document, 'groups')
      : undefined;
  if (!Array.isArray(groups) || !groups.every(isProvisioningGroup)) {
    throw createError.internal(
      `${ALERT_RULES_FILE} has no rule groups in the provisioning shape`
    );
  }
  return groups;
};

export const toRuleGroupBody = (
  group: ProvisioningGroup,
  folderUid: string
): RuleGroupBody => ({
  title: group.name,
  interval: durationInSeconds(group.interval),
  rules: group.rules.map((rule) => ({
    ...rule,
    folderUID: folderUid,
    ruleGroup: group.name
  }))
});

class GrafanaClient {
  constructor(
    private readonly target: GrafanaTarget,
    private readonly fetch: UploadFetch
  ) {}

  async request(
    item: string,
    method: string,
    path: string,
    options: { body?: unknown; headers?: Record<string, string> } = {}
  ): Promise<unknown> {
    const response = await this.fetch(`${this.target.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.target.token}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...options.headers
      },
      ...(options.body !== undefined && { body: JSON.stringify(options.body) })
    });
    if (!response.ok) {
      throw createError.internal(`${item} failed with HTTP ${response.status}`);
    }
    return response.json();
  }
}

const isFolderSummary = (value: unknown): value is FolderSummary =>
  typeof value === 'object' &&
  value !== null &&
  typeof Reflect.get(value, 'uid') === 'string' &&
  typeof Reflect.get(value, 'title') === 'string';

const findOrCreateFolder = async (
  client: GrafanaClient,
  print: UploadDependencies['print']
): Promise<string> => {
  const folders = await client.request(
    `Folder ${GRAFANA_FOLDER_TITLE}`,
    'GET',
    '/api/folders'
  );
  const existing = Array.isArray(folders)
    ? folders
        .filter(isFolderSummary)
        .find((folder) => folder.title === GRAFANA_FOLDER_TITLE)
    : undefined;
  if (existing) {
    print(`Folder ${GRAFANA_FOLDER_TITLE}: reused (${existing.uid})`);
    return existing.uid;
  }
  const created = await client.request(
    `Folder ${GRAFANA_FOLDER_TITLE}`,
    'POST',
    '/api/folders',
    { body: { title: GRAFANA_FOLDER_TITLE } }
  );
  if (!isFolderSummary(created)) {
    throw createError.internal(
      `Folder ${GRAFANA_FOLDER_TITLE} was created but Grafana returned no uid`
    );
  }
  print(`Folder ${GRAFANA_FOLDER_TITLE}: created (${created.uid})`);
  return created.uid;
};

type PreparedUpload = {
  dashboards: Array<{ file: string; dashboard: Dashboard }>;
  ruleGroups: ProvisioningGroup[];
};

const prepareUpload = async ({
  readFile,
  listDashboardFiles
}: UploadDependencies): Promise<PreparedUpload> => {
  const dashboardFiles = await listDashboardFiles();
  const dashboards = await Promise.all(
    dashboardFiles.map(async (file) => {
      const rendered = renderPlaceholders(await readFile(file));
      refuseUnresolvedPlaceholders(file, rendered);
      return { file, dashboard: JSON.parse(rendered) as Dashboard };
    })
  );
  // Grafana's provisioning fills in placeholders in datasourceUid but not in a
  // query's model, so the local file states its environment literally.
  const renderedRules = renderPlaceholders(
    await readFile(ALERT_RULES_FILE)
  ).replaceAll(LOCAL_ENVIRONMENT_MATCHER, CLOUD_ENVIRONMENT_MATCHER);
  refuseUnresolvedPlaceholders(ALERT_RULES_FILE, renderedRules);
  return { dashboards, ruleGroups: parseRuleGroups(renderedRules) };
};

const upload = async (deps: UploadDependencies): Promise<void> => {
  const target = readTarget(deps.env);
  const { dashboards, ruleGroups } = await prepareUpload(deps);
  const client = new GrafanaClient(target, deps.fetch);
  const folderUid = await findOrCreateFolder(client, deps.print);

  for (const { file, dashboard } of dashboards) {
    const item = `Dashboard ${file}`;
    await client.request(item, 'POST', '/api/dashboards/db', {
      body: {
        dashboard: { ...dashboard, id: null },
        folderUid,
        overwrite: true
      }
    });
    deps.print(`${item}: uploaded`);
  }

  for (const group of ruleGroups) {
    const item = `Rule group ${group.name}`;
    await client.request(
      item,
      'PUT',
      `/api/v1/provisioning/folder/${encodeURIComponent(folderUid)}/rule-groups/${encodeURIComponent(group.name)}`,
      {
        body: toRuleGroupBody(group, folderUid),
        headers: { 'X-Disable-Provenance': 'true' }
      }
    );
    deps.print(`${item}: uploaded (${group.rules.length} rules)`);
  }
};

const describeFailure = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const runUpload = async (deps: UploadDependencies): Promise<number> => {
  try {
    await upload(deps);
    return 0;
  } catch (error) {
    deps.print(`Upload failed: ${describeFailure(error)}`);
    return 1;
  }
};
