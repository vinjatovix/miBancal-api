import { type Meter, metrics } from '@opentelemetry/api';

const AGRO_METER_SCOPE = 'agro-back';

// Asked for when a component is built, never at import time: the metrics API
// has no proxy provider, so a Meter taken before the SDK registers its
// provider stays a no-op for good.
export const agroMeter = (): Meter => metrics.getMeter(AGRO_METER_SCOPE);
