import { EventEmitter } from 'node:events';

import type { Mock } from 'vitest';

type Listener = (event: { payload: unknown }) => void;

export type FakeConsumerEvents = {
  events: {
    HEARTBEAT: 'consumer.heartbeat';
    GROUP_JOIN: 'consumer.group_join';
    CRASH: 'consumer.crash';
    STOP: 'consumer.stop';
  };
  on: Mock<(...args: [string, Listener]) => () => void>;
  heartbeat: () => void;
  join: () => void;
  stop: () => void;
  crash: (crash: { error: unknown; restart: boolean }) => void;
};

/** The events of a kafkajs consumer: each crash first stops the group. */
export const buildFakeConsumerEvents = (): FakeConsumerEvents => {
  const emitter = new EventEmitter();
  const emit = (event: string, payload: unknown = null): void => {
    emitter.emit(event, { payload });
  };

  return {
    events: {
      HEARTBEAT: 'consumer.heartbeat',
      GROUP_JOIN: 'consumer.group_join',
      CRASH: 'consumer.crash',
      STOP: 'consumer.stop'
    },
    on: vi.fn((event: string, listener: Listener) => {
      emitter.on(event, listener);
      return () => emitter.off(event, listener);
    }),
    heartbeat: () => emit('consumer.heartbeat'),
    join: () => emit('consumer.group_join'),
    stop: () => emit('consumer.stop'),
    crash: (crash) => {
      emit('consumer.stop');
      emit('consumer.crash', crash);
    }
  };
};
