import {
  markInstrumentationLoaded,
  startTelemetry
} from '../../Contexts/shared/infrastructure/telemetry/index.js';

markInstrumentationLoaded();

await startTelemetry({
  serviceName: 'weather-worker',
  metrics: false,
  tracing: false
});
