import { v4 as uuidv4, v7 as uuidv7 } from 'uuid';
import type { Mock } from 'vitest';

import type {
  ConsumerContainer,
  ConsumerContainerCradle
} from '../../../../src/apps/consumerWorker/wiring/ConsumerContainerCradle.js';
import {
  buildConsumerDispatcher,
  CONSUMER_REGISTRATIONS
} from '../../../../src/apps/consumerWorker/wiring/consumerRegistry.js';
import {
  ConsumerDispatcher,
  type KafkaDomainEventEnvelope
} from '../../../../src/Contexts/shared/application/consumers/index.js';
import type { AppLogger } from '../../../../src/Contexts/shared/plugins/index.js';

type FakeConsumer = {
  name: string;
  eventNames: ReadonlySet<string>;
  handle: Mock<(...args: [KafkaDomainEventEnvelope]) => Promise<void>>;
};

const buildLogger = (): AppLogger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn()
});

const buildConsumer = (
  name: string,
  eventNames: readonly string[]
): FakeConsumer => ({
  name,
  eventNames: new Set(eventNames),
  handle: vi
    .fn<(...args: [KafkaDomainEventEnvelope]) => Promise<void>>()
    .mockResolvedValue(undefined)
});

const buildEnvelope = (eventName: string): KafkaDomainEventEnvelope => {
  const plantId = uuidv4();
  return {
    eventId: uuidv7(),
    eventName,
    aggregateId: plantId,
    occurredAt: new Date().toISOString(),
    payload: { plantId }
  };
};

const buildContainer = (
  consumersByKey: Record<string, FakeConsumer>,
  logger: AppLogger
): { container: ConsumerContainer; resolve: Mock } => {
  const resolve = vi.fn((key: keyof ConsumerContainerCradle) => {
    if (key === 'logger') return logger;
    return consumersByKey[key as string];
  });
  return { container: { resolve } as unknown as ConsumerContainer, resolve };
};

describe('consumerRegistry', () => {
  it('registers the plant likes counter, the bed deletion crop cascade and the reminder consumers', () => {
    expect(CONSUMER_REGISTRATIONS).toEqual([
      'plantLikesCounterConsumer',
      'removeCropsOnBedDeletedConsumer',
      'dismissRemindersOnCropRemovedConsumer',
      'dismissRemindersOnBedDeletedConsumer',
      'dismissRemindersOnBedEmptiedConsumer',
      'alignRemindersOnCropTransplantedConsumer',
      'updateRemindersOnWorkLoggedConsumer',
      'deleteContentsOnLocationDeletedConsumer'
    ]);
  });

  it('resolves every registered consumer key and the logger from the container into a ConsumerDispatcher', () => {
    const logger = buildLogger();
    const plantLikesConsumer = buildConsumer('plant-likes-counter', [
      'plant.liked',
      'plant.unliked'
    ]);
    const consumersByKey: Record<string, FakeConsumer> = {
      plantLikesCounterConsumer: plantLikesConsumer,
      removeCropsOnBedDeletedConsumer: buildConsumer(
        'bed-deleted-crop-cascade',
        ['bed.deleted']
      ),
      dismissRemindersOnCropRemovedConsumer: buildConsumer(
        'crop-removed-reminder-dismissal',
        ['plant-instance.removed']
      ),
      dismissRemindersOnBedDeletedConsumer: buildConsumer(
        'bed-deleted-reminder-dismissal',
        ['bed.deleted']
      ),
      dismissRemindersOnBedEmptiedConsumer: buildConsumer(
        'bed-emptied-reminder-dismissal',
        ['plant-instance.removed', 'plant-instance.transplanted']
      ),
      alignRemindersOnCropTransplantedConsumer: buildConsumer(
        'crop-transplanted-reminder-alignment',
        ['plant-instance.transplanted']
      ),
      updateRemindersOnWorkLoggedConsumer: buildConsumer(
        'work-logged-reminder-update',
        ['cultivation-log-entry.recorded']
      ),
      deleteContentsOnLocationDeletedConsumer: buildConsumer(
        'location-deleted-contents-cascade',
        ['location.deleted']
      )
    };
    const { container, resolve } = buildContainer(consumersByKey, logger);

    const dispatcher = buildConsumerDispatcher(container);

    expect(dispatcher).toBeInstanceOf(ConsumerDispatcher);
    for (const key of CONSUMER_REGISTRATIONS) {
      expect(resolve).toHaveBeenCalledWith(key);
    }
    expect(resolve).toHaveBeenCalledWith('logger');
  });

  it('builds a dispatcher that routes declared events to registered consumers and ignores undeclared events', async () => {
    const logger = buildLogger();
    const plantLikesConsumer = buildConsumer('plant-likes-counter', [
      'plant.liked',
      'plant.unliked'
    ]);
    const cropCascadeConsumer = buildConsumer('bed-deleted-crop-cascade', [
      'bed.deleted'
    ]);
    const reminderDismissalConsumer = buildConsumer(
      'crop-removed-reminder-dismissal',
      ['plant-instance.removed']
    );
    const bedReminderDismissalConsumer = buildConsumer(
      'bed-deleted-reminder-dismissal',
      ['bed.deleted']
    );
    const bedEmptiedConsumer = buildConsumer('bed-emptied-reminder-dismissal', [
      'plant-instance.removed',
      'plant-instance.transplanted'
    ]);
    const alignmentConsumer = buildConsumer(
      'crop-transplanted-reminder-alignment',
      ['plant-instance.transplanted']
    );
    const workLoggedConsumer = buildConsumer('work-logged-reminder-update', [
      'cultivation-log-entry.recorded'
    ]);
    const locationCascadeConsumer = buildConsumer(
      'location-deleted-contents-cascade',
      ['location.deleted']
    );
    const consumersByKey: Record<string, FakeConsumer> = {
      plantLikesCounterConsumer: plantLikesConsumer,
      removeCropsOnBedDeletedConsumer: cropCascadeConsumer,
      dismissRemindersOnCropRemovedConsumer: reminderDismissalConsumer,
      dismissRemindersOnBedDeletedConsumer: bedReminderDismissalConsumer,
      dismissRemindersOnBedEmptiedConsumer: bedEmptiedConsumer,
      alignRemindersOnCropTransplantedConsumer: alignmentConsumer,
      updateRemindersOnWorkLoggedConsumer: workLoggedConsumer,
      deleteContentsOnLocationDeletedConsumer: locationCascadeConsumer
    };
    const { container } = buildContainer(consumersByKey, logger);
    const dispatcher = buildConsumerDispatcher(container);

    await dispatcher.dispatch(buildEnvelope('plant.liked'));
    await dispatcher.dispatch(buildEnvelope('bed.deleted'));
    await dispatcher.dispatch(buildEnvelope('plant-instance.removed'));
    await dispatcher.dispatch(buildEnvelope('plant-instance.transplanted'));
    await dispatcher.dispatch(buildEnvelope('location.deleted'));
    await dispatcher.dispatch(buildEnvelope('cultivation-log-entry.recorded'));
    await dispatcher.dispatch(buildEnvelope('unrelated.event'));

    expect(plantLikesConsumer.handle).toHaveBeenCalledTimes(1);
    expect(plantLikesConsumer.handle).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'plant.liked' })
    );
    expect(cropCascadeConsumer.handle).toHaveBeenCalledTimes(1);
    expect(cropCascadeConsumer.handle).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'bed.deleted' })
    );
    expect(reminderDismissalConsumer.handle).toHaveBeenCalledTimes(1);
    expect(reminderDismissalConsumer.handle).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'plant-instance.removed' })
    );
    expect(bedReminderDismissalConsumer.handle).toHaveBeenCalledTimes(1);
    expect(bedReminderDismissalConsumer.handle).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'bed.deleted' })
    );
    expect(bedEmptiedConsumer.handle).toHaveBeenCalledTimes(2);
    expect(bedEmptiedConsumer.handle).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'plant-instance.removed' })
    );
    expect(bedEmptiedConsumer.handle).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'plant-instance.transplanted' })
    );
    expect(alignmentConsumer.handle).toHaveBeenCalledTimes(1);
    expect(alignmentConsumer.handle).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'plant-instance.transplanted' })
    );
    expect(workLoggedConsumer.handle).toHaveBeenCalledTimes(1);
    expect(workLoggedConsumer.handle).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'cultivation-log-entry.recorded' })
    );
    expect(locationCascadeConsumer.handle).toHaveBeenCalledTimes(1);
    expect(locationCascadeConsumer.handle).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'location.deleted' })
    );
  });
});
