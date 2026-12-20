import { cultivationLogEntryRecordedPayloadSchema } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/events/index.js';
import { random } from '../../../../shared/fixtures/random.js';

describe('cultivationLogEntryRecordedPayloadSchema', () => {
  const validPayload = (): Record<string, unknown> => ({
    cultivationLogEntryId: random.uuid(),
    ownerId: random.uuid(),
    bedId: random.uuid(),
    type: 'watering',
    date: '2026-12-10'
  });

  it('extracts the owner and leaves out the fields nobody reads', () => {
    const payload = validPayload();

    const result = cultivationLogEntryRecordedPayloadSchema.safeParse(payload);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ ownerId: payload.ownerId });
  });

  it('accepts a payload whose unread fields are malformed', () => {
    const result = cultivationLogEntryRecordedPayloadSchema.safeParse({
      ...validPayload(),
      type: 'sowing',
      date: 'yesterday'
    });

    expect(result.success).toBe(true);
  });

  it.each([
    ['without an owner', undefined],
    ['with an owner that is not a UUID', 'not-a-uuid']
  ])('refuses a payload %s', (_case, ownerId) => {
    const result = cultivationLogEntryRecordedPayloadSchema.safeParse({
      ...validPayload(),
      ownerId
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map(({ path }) => path)).toEqual([['ownerId']]);
  });
});
