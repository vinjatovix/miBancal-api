import { WeatherProviderUnavailableError } from './WeatherProviderUnavailableError.js';

export class WeatherProviderRateLimitedError extends WeatherProviderUnavailableError {
  constructor(
    message = 'Weather provider rejected the request for exceeding its limits'
  ) {
    super(message);
  }
}
