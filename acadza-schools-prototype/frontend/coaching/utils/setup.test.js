import { describe, test, expect } from 'vitest';
import { generatePassword, fieldErrorsFrom, parseTarget, sumTargets } from './setup';

describe('setup helpers', () => {
  test('generatePassword makes a 10-character password', () => {
    const pw = generatePassword();
    expect(pw).toHaveLength(10);
    expect(generatePassword()).not.toBe(pw);
  });

  test('fieldErrorsFrom maps validation details to field names', () => {
    const err = { code: 'VALIDATION_ERROR', details: [{ path: 'standardFee', message: 'Bad fee' }] };
    expect(fieldErrorsFrom(err)).toEqual({ standardFee: 'Bad fee' });
    expect(fieldErrorsFrom({ code: 'USERNAME_TAKEN' })).toEqual({});
  });

  test('parseTarget accepts empty as no target and whole numbers 0 to 10000', () => {
    expect(parseTarget('')).toEqual({ value: null });
    expect(parseTarget(' 8 ')).toEqual({ value: 8 });
    expect(parseTarget('0')).toEqual({ value: 0 });
    expect(parseTarget('10000')).toEqual({ value: 10000 });
    expect(parseTarget('10001').error).toBeDefined();
    expect(parseTarget('2.5').error).toBeDefined();
    expect(parseTarget('-1').error).toBeDefined();
  });

  test('sumTargets adds filled inputs and is null when none are filled', () => {
    expect(sumTargets(['8', '', '9'])).toBe(17);
    expect(sumTargets(['', ''])).toBeNull();
  });

});
