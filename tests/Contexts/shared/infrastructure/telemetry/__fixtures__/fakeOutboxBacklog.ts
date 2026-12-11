export type FakeOutboxBacklog = {
  oldestPendingCreatedAt: jest.Mock<Promise<Date | undefined>, []>;
  answerWith: (createdAt: Date | undefined) => void;
  failWith: (error: Error) => void;
};

export const buildFakeOutboxBacklog = (): FakeOutboxBacklog => {
  let next: () => Promise<Date | undefined> = () => Promise.resolve(undefined);
  const oldestPendingCreatedAt = jest.fn<Promise<Date | undefined>, []>(() =>
    next()
  );

  return {
    oldestPendingCreatedAt,
    answerWith: (createdAt) => {
      next = () => Promise.resolve(createdAt);
    },
    failWith: (error) => {
      next = () => Promise.reject(error);
    }
  };
};
