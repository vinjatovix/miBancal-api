import type {
  EventTiming,
  WeatherRiskEntry
} from '../../weatherRisk/types/index.js';
import { type Attention, mostUrgent } from './Attention.js';

const eventAttention = (timing: EventTiming): Attention => {
  switch (timing) {
    case 'underWay':
      return 'now';
    case 'expected':
      return 'soon';
    case 'ended':
      return 'watch';
  }
};

export const weatherRiskAttention = ({
  days,
  infectionEvents
}: Pick<WeatherRiskEntry, 'days' | 'infectionEvents'>): Attention =>
  mostUrgent([
    ...infectionEvents.map(({ timing }) => eventAttention(timing)),
    days.some(({ inSeason }) => inSeason) ? 'watch' : 'none'
  ]);
