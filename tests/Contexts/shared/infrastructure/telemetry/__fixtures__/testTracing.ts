import { context, propagation, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import {
  InMemorySpanExporter,
  type ReadableSpan,
  SimpleSpanProcessor,
  TracerProvider
} from '@opentelemetry/sdk-trace';

export type TestTracing = {
  finishedSpans(): ReadableSpan[];
  shutdown(): Promise<void>;
};

export const startTestTracing = (): TestTracing => {
  const exporter = new InMemorySpanExporter();
  const provider = new TracerProvider({
    spanProcessors: [new SimpleSpanProcessor({ exporter })]
  });
  context.setGlobalContextManager(
    new AsyncLocalStorageContextManager().enable()
  );
  trace.setGlobalTracerProvider(provider);

  return {
    finishedSpans: () => exporter.getFinishedSpans(),
    shutdown: async () => {
      trace.disable();
      context.disable();
      propagation.disable();
      await provider.shutdown();
    }
  };
};
