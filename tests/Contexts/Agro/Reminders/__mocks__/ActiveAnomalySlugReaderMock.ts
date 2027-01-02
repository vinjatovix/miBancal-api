import type { Mock } from 'vitest';

import type { ActiveAnomalySlugReader } from '../../../../../src/Contexts/Agro/Reminders/application/queries/ActiveAnomalySlugReader.js';

export class ActiveAnomalySlugReaderMock implements ActiveAnomalySlugReader {
  readonly findExistingSlugsMock: Mock = vi.fn();
  private readonly active = new Set<string>();

  findExistingSlugs(slugs: readonly string[]): Promise<readonly string[]> {
    this.findExistingSlugsMock(slugs);

    return Promise.resolve(slugs.filter((slug) => this.active.has(slug)));
  }

  givenActive(...slugs: string[]): void {
    for (const slug of slugs) {
      this.active.add(slug);
    }
  }

  assertCalledOnceWith(slugs: readonly string[]): void {
    expect(this.findExistingSlugsMock).toHaveBeenCalledTimes(1);
    expect(this.findExistingSlugsMock).toHaveBeenCalledWith(slugs);
  }

  assertNotCalled(): void {
    expect(this.findExistingSlugsMock).not.toHaveBeenCalled();
  }
}
