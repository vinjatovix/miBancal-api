import type {
  FavourableStretch,
  StretchTiming
} from '../../favourableConditions/index.js';
import { type Attention, mostUrgent } from './Attention.js';

const ATTENTION_BY_TIMING: Readonly<Record<StretchTiming, Attention>> = {
  underWay: 'now',
  expected: 'soon',
  ended: 'watch'
};

export const favourableAttention = (
  stretches: readonly FavourableStretch[]
): Attention =>
  mostUrgent(stretches.map(({ timing }) => ATTENTION_BY_TIMING[timing]));
