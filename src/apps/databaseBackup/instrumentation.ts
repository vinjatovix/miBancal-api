import {
  markInstrumentationLoaded,
  startTelemetry
} from '../../Contexts/shared/infrastructure/telemetry/index.js';

markInstrumentationLoaded();

await startTelemetry({
  serviceName: 'database-backup',
  metrics: false,
  tracing: false
});
