export type FakeConsumerGroupMetrics = {
  groupJoined: jest.Mock<void, []>;
};

export const buildFakeConsumerGroupMetrics = (): FakeConsumerGroupMetrics => ({
  groupJoined: jest.fn<void, []>()
});
