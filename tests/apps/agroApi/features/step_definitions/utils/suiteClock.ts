export class SuiteClock {
  #pinnedInstant: number | undefined;

  readonly now = (): Date => new Date(this.#pinnedInstant ?? Date.now());

  pinDay(day: string): void {
    this.#pinnedInstant = Date.parse(`${day}T12:00:00.000Z`);
  }

  unpin(): void {
    this.#pinnedInstant = undefined;
  }
}
