import {
  markInstrumentationLoaded,
  startTelemetry
} from '../../Contexts/shared/infrastructure/telemetry/index.js';

markInstrumentationLoaded();

await startTelemetry({
  serviceName: 'consumer-worker',
  metrics: true,
  tracing: {}
});
