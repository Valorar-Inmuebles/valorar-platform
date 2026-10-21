import { localUatDurationMs } from './property-deletion-admin-uat-duration';

describe('local E4 UAT duration', () => {
  it('defaults to 60 minutes and allows a shorter local session', () => {
    expect(localUatDurationMs(undefined)).toBe(3_600_000);
    expect(localUatDurationMs('1')).toBe(60_000);
    expect(localUatDurationMs('60')).toBe(3_600_000);
  });

  it.each(['0', '61', '15.5', '-1', ' 15', '15 ', '01', '', 'Infinity'])(
    'rejects invalid or out-of-range duration %j before creating fixtures',
    (value) => {
      expect(() => localUatDurationMs(value)).toThrow(
        'E4_UAT_MINUTES debe ser un entero entre 1 y 60.',
      );
    },
  );
});
