import type { CopyManifest } from '../../domain/index.js';

export type PackagedCollection = {
  name: string;
  /** One BSON document each. */
  documents: readonly Uint8Array[];
  /** Options and indexes, as canonical Extended JSON. */
  metadata: string;
};

export type CopyContent = {
  manifest: CopyManifest;
  collections: readonly PackagedCollection[];
};

export interface CopyPackage {
  pack(content: CopyContent): Promise<Uint8Array>;
  /** Refuses a package that does not match its own manifest. */
  open(packed: Uint8Array): Promise<CopyContent>;
}
