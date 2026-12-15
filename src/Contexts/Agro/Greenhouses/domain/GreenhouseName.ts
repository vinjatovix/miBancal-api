import { requiredText } from '../../../../shared/domain/utils/requiredText.js';
import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import { StringValueObject } from '../../../shared/domain/valueObject/StringValueObject.js';

export const GREENHOUSE_NAME_MAX_LENGTH = 100;

export class GreenhouseName extends StringValueObject {
  constructor(value: string) {
    super(requiredText(GreenhouseName.ensureType(value), 'Greenhouse.name'));

    if (this.value.length > GREENHOUSE_NAME_MAX_LENGTH) {
      throw new InvalidArgumentException('Greenhouse.name is too long', {
        name: `must not exceed ${GREENHOUSE_NAME_MAX_LENGTH} characters`
      });
    }
  }
}
