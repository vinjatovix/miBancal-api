import { startTelemetry } from '../../Contexts/shared/infrastructure/telemetry/index.js';

await startTelemetry({
  serviceName: 'outbox-worker',
  metrics: true,
  tracing: {}
});
