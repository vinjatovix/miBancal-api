export class FakeClock {
  private current: number;
  readonly sleeps: number[] = [];

  constructor(start: Date) {
    this.current = start.getTime();
  }

  readonly now = (): Date => new Date(this.current);

  readonly sleep = (ms: number): Promise<void> => {
    this.sleeps.push(ms);
    this.advance(ms);
    return Promise.resolve();
  };

  advance(ms: number): void {
    this.current += ms;
  }
}
