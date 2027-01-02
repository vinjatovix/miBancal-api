import type { Mock } from 'vitest';
export type FakeConsumerGroupMetrics = {
  groupJoined: Mock<() => void>;
};

export const buildFakeConsumerGroupMetrics = (): FakeConsumerGroupMetrics => ({
  groupJoined: vi.fn<() => void>()
});
