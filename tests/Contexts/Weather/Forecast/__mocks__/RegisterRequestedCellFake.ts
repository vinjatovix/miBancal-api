import type {
  RegisterRequestedCell,
  RegisterRequestedCellInput
} from '../../../../../src/Contexts/Weather/History/application/useCases/RegisterRequestedCell.js';
import { TestError } from '../../../../../src/shared/errors/index.js';

export class RegisterRequestedCellFake {
  readonly registered: string[] = [];
  private failing = false;

  fail(): this {
    this.failing = true;
    return this;
  }

  asUseCase(): RegisterRequestedCell {
    return this as unknown as RegisterRequestedCell;
  }

  execute(input: RegisterRequestedCellInput): Promise<void> {
    if (this.failing) {
      return Promise.reject(new TestError('registration failed'));
    }
    this.registered.push(input.cell);
    return Promise.resolve();
  }
}
