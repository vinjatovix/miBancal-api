import {
  markInstrumentationLoaded,
  startTelemetry
} from '../../Contexts/shared/infrastructure/telemetry/index.js';

markInstrumentationLoaded();

await startTelemetry({
  serviceName: 'outbox-worker',
  metrics: true,
  tracing: {}
});
