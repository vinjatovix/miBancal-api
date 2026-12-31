import type { EventHandler } from '../../../Contexts/shared/application/eventBus/index.js';
import type { AppContainer, ContainerCradle } from './ContainerCradle.js';

export type EventHandlerComponentKey = {
  [Key in keyof ContainerCradle]: ContainerCradle[Key] extends EventHandler
    ? Key
    : never;
}[keyof ContainerCradle];

export type EventSubscription = {
  eventName: string;
  handler: EventHandlerComponentKey;
};

export const EVENT_SUBSCRIPTIONS: EventSubscription[] = [];

export function registerEventSubscribers(container: AppContainer): void {
  const eventBus = container.resolve('eventBus');

  // eslint-disable-next-line sonarjs/no-empty-collection -- empty since a move writes its own log entries; kept as the place to add future reactions of the API
  for (const { eventName, handler } of EVENT_SUBSCRIPTIONS) {
    eventBus.subscribe(eventName, container.resolve(handler));
  }
}
