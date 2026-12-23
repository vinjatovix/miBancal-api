import type {
  ErasableRecordKind,
  ErasedBatch,
  OwnedRecordsEraser
} from '../../../../src/Contexts/PersonalData/domain/index.js';

type StoredRecord = { kind: ErasableRecordKind; plantId?: string };

/**
 * Holds records per account in memory and deletes them in batches like the
 * Mongo eraser. A hook can run inside `eraseBatch`, so tests can see what
 * else happens in the same unit of work.
 */
export class OwnedRecordsEraserMock implements OwnedRecordsEraser {
  readonly batches: Array<{
    kind: ErasableRecordKind;
    userId: string;
    limit: number;
  }> = [];
  private readonly records = new Map<string, StoredRecord[]>();
  private readonly failures = new Map<string, Error>();
  private readonly lateRecords = new Set<string>();
  private readonly invitations = new Map<string, number>();
  /** Names of the steps, in the order they ran. */
  readonly steps: string[] = [];
  private onBatch: () => void = () => undefined;

  hold(userId: string, kind: ErasableRecordKind, count: number): void {
    const stored = this.records.get(userId) ?? [];
    for (let index = 0; index < count; index += 1) stored.push({ kind });
    this.records.set(userId, stored);
  }

  holdLikes(userId: string, plantIds: readonly string[]): void {
    const stored = this.records.get(userId) ?? [];
    for (const plantId of plantIds)
      stored.push({ kind: 'plantLikes', plantId });
    this.records.set(userId, stored);
  }

  receiveInvitations(userId: string, count: number): void {
    this.invitations.set(userId, count);
  }

  failFor(userId: string, error: Error): void {
    this.failures.set(userId, error);
  }

  /** The final check finds a record written while the account was erased. */
  receivesLateRecordFor(userId: string): void {
    this.lateRecords.add(userId);
  }

  runOnEveryBatch(hook: () => void): void {
    this.onBatch = hook;
  }

  eraseBatch(
    kind: ErasableRecordKind,
    userId: string,
    limit: number
  ): Promise<ErasedBatch> {
    this.batches.push({ kind, userId, limit });
    this.steps.push(kind);
    this.onBatch();
    const failure = this.failures.get(userId);
    if (failure) return Promise.reject(failure);

    const stored = this.records.get(userId) ?? [];
    const taken = stored
      .filter((record) => record.kind === kind)
      .slice(0, limit);
    this.records.set(
      userId,
      stored.filter((record) => !taken.includes(record))
    );

    return Promise.resolve({
      deleted: taken.length,
      likedPlantIds: taken.flatMap(({ plantId }) =>
        plantId === undefined ? [] : [plantId]
      )
    });
  }

  detachInvitations(userId: string, limit: number): Promise<number> {
    this.steps.push('invitations');
    this.onBatch();
    const stored = this.invitations.get(userId) ?? 0;
    const detached = Math.min(stored, limit);
    this.invitations.set(userId, stored - detached);

    return Promise.resolve(detached);
  }

  holdsAny(userId: string): Promise<boolean> {
    return Promise.resolve(
      this.lateRecords.has(userId) ||
        (this.invitations.get(userId) ?? 0) > 0 ||
        (this.records.get(userId) ?? []).length > 0
    );
  }

  batchesOf(userId: string, kind: ErasableRecordKind): number {
    return this.batches.filter(
      (batch) => batch.userId === userId && batch.kind === kind
    ).length;
  }
}
