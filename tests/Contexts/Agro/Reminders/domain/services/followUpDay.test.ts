import {
  followUpDay,
  type LaterWork
} from '../../../../../../src/Contexts/Agro/Reminders/domain/services/followUpDay.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';

const work = CultivationLogEntryMother.forBed({ date: '2026-12-03' });

const later = (date: string, reacted: boolean): LaterWork => ({
  action: CultivationLogEntryMother.forBed({ date }),
  reacted
});

describe('the day to count the next reminder from', () => {
  it.each<[string, LaterWork[], string | undefined]>([
    ['is the day of the work without later work', [], '2026-12-03'],
    [
      'is the latest day of the later work that waits for a reaction',
      [
        later('2026-12-05', false),
        later('2026-12-08', false),
        later('2026-12-06', false)
      ],
      '2026-12-08'
    ],
    [
      'is none once the system reacted to the later work',
      [later('2026-12-06', true)],
      undefined
    ],
    [
      'is none once the system reacted to some of the later work',
      [later('2026-12-06', true), later('2026-12-08', false)],
      undefined
    ]
  ])('%s', (_case, laterWork, expected) => {
    expect(followUpDay(work, laterWork)?.toString()).toBe(expected);
  });
});
