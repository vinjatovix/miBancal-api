import { startTelemetry } from '../../Contexts/shared/infrastructure/telemetry/index.js';

await startTelemetry({ serviceName: 'agro-api', metrics: true });
