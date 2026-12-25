export interface CopyDecrypter {
  /** Refuses content that is incomplete, altered or made for another key. */
  decrypt(encrypted: Uint8Array): Promise<Uint8Array>;
}
