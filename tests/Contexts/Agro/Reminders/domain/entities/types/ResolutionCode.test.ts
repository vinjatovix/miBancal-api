import {
  DISMISSAL_CODES,
  fitsStatus,
  RESOLUTION_CODES
} from '../../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ResolutionCode.js';

describe('ResolutionCode', () => {
  it('should fit the action logged code only to a completed reminder', () => {
    expect(fitsStatus('actionLogged', 'completed')).toBe(true);
    expect(fitsStatus('actionLogged', 'dismissed')).toBe(false);
  });

  it.each(DISMISSAL_CODES.map((code) => [code]))(
    'should fit the dismissal code %s only to a dismissed reminder',
    (code) => {
      expect(fitsStatus(code, 'dismissed')).toBe(true);
      expect(fitsStatus(code, 'completed')).toBe(false);
    }
  );

  it.each(RESOLUTION_CODES.map((code) => [code]))(
    'should never fit the code %s to a pending reminder',
    (code) => {
      expect(fitsStatus(code, 'pending')).toBe(false);
    }
  );
});
