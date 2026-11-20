import { DomainServiceUnavailableException } from '../../../../shared/domain/errors/index.js';

export class WeatherProviderUnavailableError extends DomainServiceUnavailableException {
  constructor(message = 'Weather provider is temporarily unavailable') {
    super(message);
  }
}
