import type { HeartbeatDependency } from '../../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';

export type FakeHeartbeatGauge = {
  start: jest.Mock<void, []>;
  stop: jest.Mock<void, []>;
  heartbeat: jest.Mock<void, [HeartbeatDependency]>;
};

export const buildFakeHeartbeatGauge = (): FakeHeartbeatGauge => ({
  start: jest.fn<void, []>(),
  stop: jest.fn<void, []>(),
  heartbeat: jest.fn<void, [HeartbeatDependency]>()
});
