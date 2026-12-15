import type {
  Meter,
  ObservableCallback,
  ObservableGauge
} from '@opentelemetry/api';

const HEARTBEAT_AGE_METRIC = 'agro.dependency.heartbeat.age';
const DEPENDENCY_ATTRIBUTE = 'agro.dependency';
const MILLISECONDS_PER_SECOND = 1000;

export type HeartbeatDependency = 'mongodb' | 'kafka';

export type DependencyHeartbeatGaugeDependencies = {
  meter: Meter;
  now: () => number;
  dependencies: ReadonlyArray<HeartbeatDependency>;
};

export type MongoHeartbeatSource = {
  on(event: 'serverHeartbeatSucceeded', listener: () => void): unknown;
};

export class DependencyHeartbeatGauge {
  private readonly now: () => number;
  private readonly dependencies: ReadonlyArray<HeartbeatDependency>;
  private readonly gauge: ObservableGauge;
  private readonly lastHeartbeatAt = new Map<HeartbeatDependency, number>();
  private started = false;

  constructor({
    meter,
    now,
    dependencies
  }: DependencyHeartbeatGaugeDependencies) {
    this.now = now;
    this.dependencies = dependencies;
    this.gauge = meter.createObservableGauge(HEARTBEAT_AGE_METRIC, {
      description:
        'Seconds since the last successful heartbeat of a dependency; since start before the first one.',
      unit: 's'
    });
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    const startedAt = this.now();
    for (const dependency of this.dependencies) {
      if (!this.lastHeartbeatAt.has(dependency)) {
        this.lastHeartbeatAt.set(dependency, startedAt);
      }
    }
    this.gauge.addCallback(this.observe);
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    this.gauge.removeCallback(this.observe);
  }

  heartbeat(dependency: HeartbeatDependency): void {
    if (!this.dependencies.includes(dependency)) return;
    this.lastHeartbeatAt.set(dependency, this.now());
  }

  private readonly observe: ObservableCallback = (result) => {
    const now = this.now();
    for (const [dependency, at] of this.lastHeartbeatAt) {
      result.observe(Math.max(0, (now - at) / MILLISECONDS_PER_SECOND), {
        [DEPENDENCY_ATTRIBUTE]: dependency
      });
    }
  };
}

export const trackMongoHeartbeats = (
  client: MongoHeartbeatSource,
  gauge: DependencyHeartbeatGauge
): void => {
  client.on('serverHeartbeatSucceeded', () => {
    gauge.heartbeat('mongodb');
  });
};
