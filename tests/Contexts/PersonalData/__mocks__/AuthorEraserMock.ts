import type {
  AuditedRecordKind,
  AuthorEraser
} from '../../../../src/Contexts/PersonalData/domain/index.js';

/** Counts the records of each kind that name each username. */
export class AuthorEraserMock implements AuthorEraser {
  private readonly named = new Map<string, number>();
  private readonly lateNames = new Set<string>();
  /** The kinds asked for, in order. */
  readonly kinds: AuditedRecordKind[] = [];
  private onBatch: () => void = () => undefined;

  names(username: string, kind: AuditedRecordKind, count: number): void {
    this.named.set(`${kind}:${username}`, count);
  }

  /** The final check finds a name written while the account was erased. */
  receivesLateNameOf(username: string): void {
    this.lateNames.add(username);
  }

  runOnEveryBatch(hook: () => void): void {
    this.onBatch = hook;
  }

  eraseBatch(
    kind: AuditedRecordKind,
    username: string,
    limit: number
  ): Promise<number> {
    this.kinds.push(kind);
    this.onBatch();
    const key = `${kind}:${username}`;
    const stored = this.named.get(key) ?? 0;
    const changed = Math.min(stored, limit);
    this.named.set(key, stored - changed);

    return Promise.resolve(changed);
  }

  namesAny(username: string): Promise<boolean> {
    return Promise.resolve(
      this.lateNames.has(username) ||
        [...this.named].some(
          ([key, count]) => key.endsWith(`:${username}`) && count > 0
        )
    );
  }
}
