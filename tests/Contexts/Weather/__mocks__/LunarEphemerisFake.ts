import type { CoordinatesPrimitives } from '../../../../src/Contexts/shared/domain/spatial/index.js';
import type {
  LunarEphemeris,
  MoonRiseSet
} from '../../../../src/Contexts/Weather/shared/domain/index.js';

const FAKE_PHASE = 0.25;

export class LunarEphemerisFake implements LunarEphemeris {
  readonly phaseCalls: string[] = [];
  readonly riseSetCalls: string[] = [];

  phaseAt(date: string): number {
    this.phaseCalls.push(date);
    return FAKE_PHASE;
  }

  riseSet(
    date: string,
    _coordinates: CoordinatesPrimitives,
    _timezone: string
  ): MoonRiseSet {
    this.riseSetCalls.push(date);
    return { moonrise: `${date}T14:37` };
  }

  get totalCalls(): number {
    return this.phaseCalls.length + this.riseSetCalls.length;
  }
}
