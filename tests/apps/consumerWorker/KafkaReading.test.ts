import type { Consumer } from 'kafkajs';

import { KafkaReading } from '../../../src/apps/consumerWorker/KafkaReading.js';
import { createError } from '../../../src/shared/errors/index.js';
import { buildFakeConsumerGroupMetrics } from '../../Contexts/shared/infrastructure/telemetry/__fixtures__/fakeConsumerGroupMetrics.js';
import { buildFakeHeartbeatGauge } from '../../Contexts/shared/infrastructure/telemetry/__fixtures__/fakeHeartbeatGauge.js';
import { buildFakeConsumerEvents } from './__fixtures__/consumerEvents.js';

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

const buildHarness = () => {
  const consumer = buildFakeConsumerEvents();
  const heartbeatGauge = buildFakeHeartbeatGauge();
  const consumerGroupMetrics = buildFakeConsumerGroupMetrics();
  const onDefinitiveStop = jest.fn<void, [unknown]>();
  const reading = new KafkaReading({
    consumer: consumer as unknown as Consumer,
    heartbeatGauge,
    consumerGroupMetrics,
    onDefinitiveStop
  });

  return {
    consumer,
    heartbeatGauge,
    consumerGroupMetrics,
    onDefinitiveStop,
    reading
  };
};

describe('KafkaReading', () => {
  const failure = createError.test('broker gone');

  describe('before the first join', () => {
    it('ends the wait when the consumer joins its group', async () => {
      const { reading, consumer } = buildHarness();
      const join = reading.nextJoin();

      consumer.join();

      await expect(join).resolves.toBeUndefined();
    });

    it('fails the wait with the cause of a crash without restart, and reports no definitive stop', async () => {
      const { reading, consumer, onDefinitiveStop } = buildHarness();
      const join = reading.nextJoin();

      consumer.crash({ error: failure, restart: false });

      await expect(join).rejects.toBe(failure);
      expect(onDefinitiveStop).not.toHaveBeenCalled();
    });

    it('keeps waiting after a crash that kafkajs restarts, until it joins', async () => {
      const { reading, consumer } = buildHarness();
      const settled = jest.fn();
      const join = reading.nextJoin().finally(settled);

      consumer.crash({ error: failure, restart: true });
      await flushPromises();
      expect(settled).not.toHaveBeenCalled();
      consumer.join();

      await expect(join).resolves.toBeUndefined();
    });

    it('allows a new wait after a failed one that nobody read', async () => {
      const { reading, consumer } = buildHarness();
      void reading.nextJoin();

      consumer.crash({ error: failure, restart: false });
      await flushPromises();
      const nextJoin = reading.nextJoin();
      consumer.join();

      await expect(nextJoin).resolves.toBeUndefined();
    });

    it('counts each join and heartbeat once after several attempts', async () => {
      const { reading, consumer, consumerGroupMetrics, heartbeatGauge } =
        buildHarness();
      const failed = reading.nextJoin();
      consumer.crash({ error: failure, restart: false });
      await expect(failed).rejects.toBe(failure);
      const join = reading.nextJoin();

      consumer.join();
      consumer.heartbeat();

      await expect(join).resolves.toBeUndefined();
      expect(consumerGroupMetrics.groupJoined).toHaveBeenCalledTimes(1);
      expect(heartbeatGauge.heartbeat.mock.calls).toEqual([['kafka']]);
    });
  });

  describe('after a join', () => {
    it('reports one definitive stop with its cause', () => {
      const { consumer, onDefinitiveStop } = buildHarness();
      consumer.join();

      consumer.crash({ error: failure, restart: false });
      consumer.crash({ error: createError.test('again'), restart: false });

      expect(onDefinitiveStop.mock.calls).toEqual([[failure]]);
    });

    it('reports nothing while kafkajs restarts the consumer by itself', () => {
      const { consumer, onDefinitiveStop } = buildHarness();
      consumer.join();

      consumer.crash({ error: failure, restart: true });

      expect(onDefinitiveStop).not.toHaveBeenCalled();
    });

    it('reports one stop when kafkajs restarts first and then gives up', () => {
      const { consumer, onDefinitiveStop } = buildHarness();
      consumer.join();

      consumer.crash({ error: createError.test('first'), restart: true });
      consumer.crash({ error: failure, restart: false });

      expect(onDefinitiveStop.mock.calls).toEqual([[failure]]);
    });
  });

  describe('deferred resumes', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('runs a resume once, after its delay', () => {
      const { reading } = buildHarness();
      const resume = jest.fn();
      reading.resumeAfter(resume, 3000);

      jest.advanceTimersByTime(2999);
      expect(resume).not.toHaveBeenCalled();
      jest.advanceTimersByTime(60_000);

      expect(resume).toHaveBeenCalledTimes(1);
    });

    it('cancels every pending resume when the consumer stops', () => {
      const { reading, consumer } = buildHarness();
      const resume = jest.fn();
      reading.resumeAfter(resume, 3000);
      reading.resumeAfter(resume, 5000);

      consumer.stop();
      jest.advanceTimersByTime(60_000);

      expect(resume).not.toHaveBeenCalled();
      expect(jest.getTimerCount()).toBe(0);
    });
  });
});
