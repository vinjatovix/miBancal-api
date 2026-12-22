import { PlantInstanceTransplanted } from '../../../Contexts/Agro/PlantInstances/domain/events/index.js';
import type { EventHandler } from '../../../Contexts/shared/application/eventBus/index.js';
import type { DomainEvent } from '../../../Contexts/shared/domain/events/index.js';
import type { AppContainer, ContainerCradle } from './ContainerCradle.js';

type EventExecutable = {
  execute: (event: DomainEvent<never>) => Promise<void>;
};

export type EventHandlerComponentKey = {
  [Key in keyof ContainerCradle]: ContainerCradle[Key] extends EventHandler
    ? Key
    : ContainerCradle[Key] extends EventExecutable
      ? Key
      : never;
}[keyof ContainerCradle];

export type EventSubscription = {
  eventName: string;
  handler: EventHandlerComponentKey;
};

export const EVENT_SUBSCRIPTIONS: EventSubscription[] = [
  {
    eventName: PlantInstanceTransplanted.EVENT_NAME,
    handler: 'recordTransplantOnPlantInstanceTransplanted'
  }
];

export function registerEventSubscribers(container: AppContainer): void {
  const eventBus = container.resolve('eventBus');

  for (const { eventName, handler } of EVENT_SUBSCRIPTIONS) {
    const resolved = container.resolve(handler);
    const callback: EventHandler =
      typeof resolved === 'function'
        ? resolved
        : (event) =>
            (resolved as EventExecutable).execute(
              event as unknown as DomainEvent<never>
            );
    eventBus.subscribe(eventName, callback);
  }
}
