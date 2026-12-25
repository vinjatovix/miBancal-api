import type { PackagedCollection } from './CopyPackage.js';

export type LoadedCollection = {
  name: string;
  documents: number;
  indexes: number;
};

export interface CopyLoader {
  assertTargetIsEmpty(): Promise<void>;
  load(collections: readonly PackagedCollection[]): Promise<LoadedCollection[]>;
}
