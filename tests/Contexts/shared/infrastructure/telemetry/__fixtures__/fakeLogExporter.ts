import { resourceFromAttributes } from '@opentelemetry/resources';
import type {
  LogRecordExporter,
  ReadableLogRecord
} from '@opentelemetry/sdk-logs';
import type { Mock } from 'vitest';

type ExportArguments = Parameters<LogRecordExporter['export']>;
type ExportResult = Parameters<ExportArguments[1]>[0];

export const EXPORT_FAILURE = new TypeError(
  'connect ECONNREFUSED 127.0.0.1:4318'
);

export const EXPORT_SUCCEEDED: ExportResult = { code: 0 };
export const EXPORT_FAILED: ExportResult = {
  code: 1,
  error: EXPORT_FAILURE
};

const RECORD_TIME: [number, number] = [1_765_447_200, 0];

export const buildLogRecord = (body: string): ReadableLogRecord => ({
  hrTime: RECORD_TIME,
  hrTimeObserved: RECORD_TIME,
  body,
  resource: resourceFromAttributes({ 'service.name': 'agro-api' }),
  instrumentationScope: { name: 'agro' },
  attributes: {},
  droppedAttributesCount: 0
});

export type FakeLogExporter = {
  export: Mock<(...args: ExportArguments) => void>;
  shutdown: Mock<() => Promise<void>>;
  forceFlush: Mock<() => Promise<void>>;
  answerWith: (result: ExportResult) => void;
};

export const buildFakeLogExporter = (): FakeLogExporter => {
  let nextResult = EXPORT_SUCCEEDED;

  return {
    export: vi.fn<(...args: ExportArguments) => void>(
      (_records, resultCallback) => {
        resultCallback(nextResult);
      }
    ),
    shutdown: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    forceFlush: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    answerWith: (result) => {
      nextResult = result;
    }
  };
};
