import type { AppContainer } from '../../../../src/apps/agroApi/wiring/ContainerCradle.js';
import { registerEventSubscribers } from '../../../../src/apps/agroApi/wiring/eventSubscriptions.js';
import type { EventHandler } from '../../../../src/Contexts/shared/application/eventBus/index.js';
import type { DomainEvent } from '../../../../src/Contexts/shared/domain/events/index.js';
import { InMemoryEventBusAdapter } from '../../../../src/Contexts/shared/infrastructure/eventBus/index.js';

describe('registerEventSubscribers', () => {
  // Every reactor the API could subscribe records its run, so the test keeps
  // guarding these events when unrelated in-process reactors are added.
  const containerWith = (
    bus: InMemoryEventBusAdapter,
    reactorRuns: string[]
  ): AppContainer =>
    ({
      resolve: (name: string): unknown => {
        if (name === 'eventBus') return bus;

        const reactor: EventHandler = () => {
          reactorRuns.push(name);
          return Promise.resolve();
        };
        return reactor;
      }
    }) as unknown as AppContainer;

  it.each([
    'bed.deleted',
    'plant.liked',
    'plant.unliked',
    'plant-instance.transplanted'
  ])(
    'runs no in-process reactor for %s, which only the consumer worker handles',
    async (eventName) => {
      const bus = new InMemoryEventBusAdapter();
      const reactorRuns: string[] = [];

      registerEventSubscribers(containerWith(bus, reactorRuns));
      await bus.publish([{ eventName } as unknown as DomainEvent]);

      expect(reactorRuns).toEqual([]);
    }
  );
});
