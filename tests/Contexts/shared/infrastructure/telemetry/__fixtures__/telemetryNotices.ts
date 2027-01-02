import type { Mock } from 'vitest';
export type TelemetryNoticeLine = Record<string, unknown>;

export type CapturedTelemetryNotices = {
  lines: () => string[];
  notices: () => TelemetryNoticeLine[];
};

export const captureTelemetryNotices = (): CapturedTelemetryNotices => {
  const write = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const lines = (): string[] =>
    write.mock.calls.map(([line]: unknown[]) => String(line));

  return {
    lines,
    notices: () =>
      lines().map((line) => JSON.parse(line) as TelemetryNoticeLine)
  };
};

export type NoticesByLevel = {
  info: Mock;
  warn: Mock;
  error: Mock;
};

export const captureNoticesByLevel = (): NoticesByLevel => {
  const byLevel: NoticesByLevel = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  };
  vi.spyOn(console, 'log').mockImplementation((line: unknown) => {
    const notice = JSON.parse(String(line)) as TelemetryNoticeLine;
    byLevel[notice.level as keyof NoticesByLevel](notice.message, notice);
  });
  return byLevel;
};
