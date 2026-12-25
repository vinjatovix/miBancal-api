import { gunzipSync, gzipSync } from 'node:zlib';

import { extract, type Header, pack } from 'tar-stream';

export type TarFile = {
  name: string;
  content: Uint8Array;
  type?: Header['type'];
};

export const readTarFiles = async (packed: Uint8Array): Promise<TarFile[]> => {
  const files: TarFile[] = [];
  const reader = extract();
  reader.end(gunzipSync(packed));
  for await (const entry of reader) {
    const chunks: Uint8Array[] = [];
    for await (const chunk of entry) chunks.push(chunk as Uint8Array);
    files.push({ name: entry.header.name, content: Buffer.concat(chunks) });
  }

  return files;
};

export const writeTarFiles = async (
  files: readonly TarFile[]
): Promise<Uint8Array> => {
  const writer = pack();
  for (const { name, content, type = 'file' } of files) {
    writer.entry(
      { name, type, ...(type === 'symlink' && { linkname: 'target' }) },
      type === 'file' ? Buffer.from(content) : ''
    );
  }
  writer.finalize();
  const chunks: Uint8Array[] = [];
  for await (const chunk of writer) chunks.push(chunk as Uint8Array);

  return gzipSync(Buffer.concat(chunks));
};
