import { requiredText } from '../../../../../shared/domain/utils/requiredText.js';
import { requiredValue } from '../../../../../shared/domain/utils/requiredValue.js';
import { Range } from '../../../../../shared/domain/value-objects/Range.js';
import type { RootSystemPrimitives } from '../entities/types/RootSystemPrimitives.js';
import type { RootSystemType } from '../entities/types/RootSystemType.js';

export class RootSystem {
  public readonly type: RootSystemType;

  constructor(
    type: RootSystemType,
    public readonly depthCm: Range,
    public readonly spreadCm: Range
  ) {
    this.type = requiredText(type, 'rootSystem.type');
  }

  static fromPrimitives(p: RootSystemPrimitives): RootSystem {
    return new RootSystem(
      requiredValue(p.type, 'knowledge.rootSystem.type'),
      Range.fromPrimitives(
        requiredValue(p.depthCm, 'knowledge.rootSystem.depthCm')
      ),
      Range.fromPrimitives(
        requiredValue(p.spreadCm, 'knowledge.rootSystem.spreadCm')
      )
    );
  }

  toPrimitives(): RootSystemPrimitives {
    return {
      type: this.type,
      depthCm: this.depthCm.toPrimitives(),
      spreadCm: this.spreadCm.toPrimitives()
    };
  }
}
