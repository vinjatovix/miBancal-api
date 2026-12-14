import { startTelemetry } from '../../Contexts/shared/infrastructure/telemetry/index.js';

await startTelemetry({
  serviceName: 'consumer-worker',
  metrics: true,
  tracing: {}
});
