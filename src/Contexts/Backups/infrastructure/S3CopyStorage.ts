import { createHash } from 'node:crypto';

import {
  GetObjectCommand,
  HeadObjectCommand,
  paginateListObjectsV2,
  PutObjectCommand,
  S3Client,
  S3ServiceException
} from '@aws-sdk/client-s3';

import type { CopyStorage, CopyToStore } from '../application/index.js';
import { CopyNotStoredException, RecordCounts } from '../domain/index.js';

const PRECONDITION_FAILED = 412;

export type S3CopyStorageOptions = {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

const isAlreadyStored = (error: unknown): boolean =>
  error instanceof S3ServiceException &&
  error.$metadata.httpStatusCode === PRECONDITION_FAILED;

export class S3CopyStorage implements CopyStorage {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor({
    endpoint,
    bucket,
    accessKeyId,
    secretAccessKey
  }: S3CopyStorageOptions) {
    this.bucket = bucket;
    this.client = new S3Client({
      region: 'auto',
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
      // R2 does not support every checksum that the client adds by default.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED'
    });
  }

  async listNames(signal: AbortSignal): Promise<string[]> {
    const names: string[] = [];
    const pages = paginateListObjectsV2(
      { client: this.client },
      { Bucket: this.bucket },
      { abortSignal: signal }
    );
    for await (const { Contents: objects } of pages) {
      for (const { Key: name } of objects ?? []) {
        if (name !== undefined) names.push(name);
      }
    }

    return names;
  }

  async readCounts(name: string, signal: AbortSignal): Promise<RecordCounts> {
    const { Metadata: metadata } = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: name }),
      { abortSignal: signal }
    );

    return RecordCounts.fromTexts(metadata ?? {});
  }

  async download(name: string): Promise<Uint8Array> {
    const { Body: body } = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: name })
    );
    if (body === undefined) {
      throw new CopyNotStoredException(`${name} has no content`);
    }

    return body.transformToByteArray();
  }

  async store(copy: CopyToStore, signal: AbortSignal): Promise<void> {
    await this.upload(copy, signal);

    const { ContentLength: storedBytes } = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: copy.name }),
      { abortSignal: signal }
    );
    if (storedBytes !== copy.content.length) {
      throw new CopyNotStoredException(
        `${copy.name} has ${storedBytes} bytes instead of ${copy.content.length}`
      );
    }
  }

  close(): void {
    this.client.destroy();
  }

  private async upload(
    { name, content, counts }: CopyToStore,
    signal: AbortSignal
  ): Promise<void> {
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: name,
          Body: content,
          ContentLength: content.length,
          // eslint-disable-next-line sonarjs/hashing -- R2 checks the transfer with Content-MD5; it is not a security control, the encryption authenticates the content
          ContentMD5: createHash('md5').update(content).digest('base64'),
          IfNoneMatch: '*',
          Metadata: counts.toTexts()
        }),
        { abortSignal: signal }
      );
    } catch (error: unknown) {
      // The name has a random part, so only a retry of this upload can find it
      // taken. The stored size decides.
      if (!isAlreadyStored(error)) throw error;
    }
  }
}
