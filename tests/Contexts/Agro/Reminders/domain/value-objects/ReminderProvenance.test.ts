import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { ReminderAnomalySlug } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderAnomalySlug.js';
import { ReminderCause } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderCause.js';
import { ReminderProvenance } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderProvenance.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

const slug = ReminderAnomalySlug.create('aphid');
const followUp = (): ReminderCause =>
  ReminderCause.followUp(randomReminderId());

describe('ReminderProvenance', () => {
  it('should make a user provenance with no cause or slug that leaves the type free', () => {
    const provenance = ReminderProvenance.user();

    expect(provenance.origin).toBe('user');
    expect(provenance.cause).toBeUndefined();
    expect(provenance.anomalySlug).toBeUndefined();
    expect(provenance.locksType).toBe(false);
    expect(provenance.toPrimitives()).toStrictEqual({ origin: 'user' });
  });

  it('should lock the type of a user reminder linked to an anomaly', () => {
    const provenance = ReminderProvenance.user(slug);

    expect(provenance.locksType).toBe(true);
    expect(provenance.toPrimitives()).toStrictEqual({
      origin: 'user',
      anomalySlug: 'aphid'
    });
  });

  it('should lock the type of a system reminder with or without a slug', () => {
    const withoutSlug = ReminderProvenance.system(followUp());
    const withSlug = ReminderProvenance.system(
      ReminderCause.anomalyRisk('emergenceWindow'),
      slug
    );

    expect(withoutSlug.origin).toBe('system');
    expect(withoutSlug.locksType).toBe(true);
    expect(withSlug.origin).toBe('system');
    expect(withSlug.locksType).toBe(true);
    expect(withSlug.toPrimitives()).toStrictEqual({
      origin: 'system',
      cause: { kind: 'anomalyRisk', outlookEntry: 'emergenceWindow' },
      anomalySlug: 'aphid'
    });
  });

  it('should reject an anomaly risk cause without an anomaly slug', () => {
    const errors = invalidArgumentErrorsOf(() =>
      ReminderProvenance.system(ReminderCause.anomalyRisk('emergenceWindow'))
    );

    expect(errors).toHaveProperty('anomalySlug');
  });

  it('should reject a system origin without a cause', () => {
    const errors = invalidArgumentErrorsOf(() =>
      ReminderProvenance.fromPrimitives({ origin: 'system' })
    );

    expect(errors).toHaveProperty('cause');
  });

  it('should reject a user origin with a cause', () => {
    const errors = invalidArgumentErrorsOf(() =>
      ReminderProvenance.fromPrimitives({
        origin: 'user',
        cause: { kind: 'followUp', previousReminderId: randomReminderId() }
      })
    );

    expect(errors).toHaveProperty('cause');
  });

  it('should reject an unknown origin', () => {
    const errors = invalidArgumentErrorsOf(() =>
      ReminderProvenance.fromPrimitives({
        origin: 'robot' as unknown as 'user'
      })
    );

    expect(errors).toHaveProperty('origin');
  });

  it('should round-trip a system provenance through its primitives', () => {
    const primitives = {
      origin: 'system',
      cause: { kind: 'followUp', previousReminderId: randomReminderId() }
    } as const;

    expect(
      ReminderProvenance.fromPrimitives(primitives).toPrimitives()
    ).toStrictEqual(primitives);
  });
});
