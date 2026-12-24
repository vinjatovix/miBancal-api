import { LiveReaderHealth } from '../../../../../src/Contexts/shared/application/outbox/index.js';
import { FakeClock } from './__fixtures__/fakeClock.js';

const MARGIN_MS = 10_000;
const SEND_MS = 100;
const OPENED_AT = Date.parse('2026-12-24T12:00:00.000Z');

describe('LiveReaderHealth', () => {
  let clock: FakeClock;
  let wallTime: number;
  let health: LiveReaderHealth;

  beforeEach(() => {
    clock = new FakeClock();
    wallTime = OPENED_AT;
    health = new LiveReaderHealth({
      clock,
      now: () => wallTime,
      marginMs: MARGIN_MS
    });
  });

  const openStream = (): void => {
    health.streamOpened();
    health.waitingForEvents();
  };

  const storedAfterOpening = (ms: number): Date => new Date(OPENED_AT + ms);

  const sendMissedEvent = (storedAt = storedAfterOpening(MARGIN_MS)): void => {
    const sendStartedAt = clock.now();
    clock.advance(SEND_MS);
    health.sentBySearch({ storedAt, sendStartedAt });
  };

  it('is silent from the send of an event that the live reader never receives', () => {
    openStream();
    clock.advance(60_000);

    sendMissedEvent();
    clock.advance(5_000);

    expect(health.silentForMs()).toBe(5_000 + SEND_MS);
  });

  it('keeps the time of the first missed event when the search sends more', () => {
    openStream();
    sendMissedEvent();
    clock.advance(5_000);

    sendMissedEvent();

    expect(health.silentForMs()).toBe(5_000 + 2 * SEND_MS);
  });

  it('is not silent while no event was missed, however long it waits', () => {
    openStream();

    clock.advance(24 * 60 * 60 * 1_000);

    expect(health.silentForMs()).toBeUndefined();
  });

  it('is not silent once it receives a late event after the search sent it', () => {
    openStream();
    sendMissedEvent();

    health.eventReceived();
    health.waitingForEvents();
    clock.advance(60_000);

    expect(health.silentForMs()).toBeUndefined();
  });

  it('is not silent when it receives an event while the search is still sending it', () => {
    openStream();
    const sendStartedAt = clock.now();
    clock.advance(SEND_MS);
    health.eventReceived();
    health.waitingForEvents();

    health.sentBySearch({
      storedAt: storedAfterOpening(MARGIN_MS),
      sendStartedAt
    });
    clock.advance(60_000);

    expect(health.silentForMs()).toBeUndefined();
  });

  it.each([
    ['before the stream opened', -1],
    ['before the stream had been open for the margin', MARGIN_MS - 1]
  ])('ignores an event stored %s', (_when, storedAfterMs) => {
    openStream();

    sendMissedEvent(storedAfterOpening(storedAfterMs));

    expect(health.silentForMs()).toBeUndefined();
  });

  it('is not silent for an event sent before the opening of the stream ended', () => {
    openStream();
    sendMissedEvent();

    wallTime += 2 * MARGIN_MS;
    openStream();
    clock.advance(60_000);

    expect(health.silentForMs()).toBeUndefined();
  });

  it('is not silent while it sends another event, and does not count that time', () => {
    openStream();
    health.eventReceived();
    clock.advance(1);
    sendMissedEvent();
    clock.advance(60_000);
    expect(health.silentForMs()).toBeUndefined();

    health.waitingForEvents();
    clock.advance(2_000);

    expect(health.silentForMs()).toBe(2_000);
  });

  it('is not silent while it waits to reconnect, nor on the next stream', () => {
    openStream();
    sendMissedEvent();

    health.streamClosed();
    clock.advance(60_000);
    expect(health.silentForMs()).toBeUndefined();
    sendMissedEvent();

    wallTime += 60_000;
    openStream();
    clock.advance(60_000);
    expect(health.silentForMs()).toBeUndefined();
  });
});
