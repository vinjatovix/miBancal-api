import type { RecordCounts } from '../../domain/index.js';

export type CopyToStore = {
  name: string;
  content: Uint8Array;
  counts: RecordCounts;
};

export interface CopyStorage {
  listNames(signal: AbortSignal): Promise<string[]>;
  readCounts(name: string, signal: AbortSignal): Promise<RecordCounts>;
  download(name: string): Promise<Uint8Array>;
  /** Ends only when the storage confirms that it holds the whole copy. */
  store(copy: CopyToStore, signal: AbortSignal): Promise<void>;
}
