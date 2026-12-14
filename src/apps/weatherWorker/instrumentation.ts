import { startTelemetry } from '../../Contexts/shared/infrastructure/telemetry/index.js';

await startTelemetry({
  serviceName: 'weather-worker',
  metrics: false,
  tracing: false
});
