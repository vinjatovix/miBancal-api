import type { Mock } from 'vitest';

import type { HeartbeatDependency } from '../../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';

export type FakeHeartbeatGauge = {
  start: Mock<() => void>;
  stop: Mock<() => void>;
  heartbeat: Mock<(...args: [HeartbeatDependency]) => void>;
};

export const buildFakeHeartbeatGauge = (): FakeHeartbeatGauge => ({
  start: vi.fn<() => void>(),
  stop: vi.fn<() => void>(),
  heartbeat: vi.fn<(...args: [HeartbeatDependency]) => void>()
});
