import type { Request } from 'express';

import {
  markInstrumentationLoaded,
  startTelemetry
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
// Direct paths: a barrel could load `mongodb` before its instrumentation.
import { getRouteTemplate } from './middlewares/helpers/requestLogContext.js';
import { API_PREFIXES } from './routes/shared/apiPrefixes.js';

markInstrumentationLoaded();

await startTelemetry({
  serviceName: 'agro-api',
  metrics: true,
  tracing: {
    http: {
      ignoredPath: API_PREFIXES.health,
      routeOf: (request) => getRouteTemplate(request as Request)
    }
  }
});
