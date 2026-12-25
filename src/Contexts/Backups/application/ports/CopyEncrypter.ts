export interface CopyEncrypter {
  encrypt(content: Uint8Array): Promise<Uint8Array>;
}
