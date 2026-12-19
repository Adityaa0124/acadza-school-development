import { describe, test, expect, vi } from 'vitest';
import { mondayOfISO, weekLabel, previousMonth, countStatuses, percentText, parseMarks, greeting, openLink, MESSAGE_STATUS_LABEL, scheduleLabel, firstNotSent } from './teaching';

describe('dates', () => {
  test('mondayOfISO', () => {
    expect(mondayOfISO('2026-12-17')).toBe('2026-12-14');
    expect(mondayOfISO('2026-12-20')).toBe('2026-12-14');
    expect(mondayOfISO('2026-12-14')).toBe('2026-12-14');
  });
  test('weekLabel', () => {
    expect(weekLabel('2026-12-14')).toBe('14–20 Dec 2026');
    expect(weekLabel('2026-12-28')).toBe('28 Dec 2026 – 3 Jan 2027');
    expect(weekLabel('2026-11-30')).toBe('30 Nov – 6 Dec 2026');
  });
  test('previousMonth', () => {
    expect(previousMonth('2027-01')).toBe('2026-12');
  });
});

describe('counts and percents', () => {
  test('countStatuses ignores unmarked rows', () => {
    expect(countStatuses([{ status: 'P' }, { status: 'A' }, { status: 'L' }, { status: null }]))
      .toEqual({ total: 4, marked: 3, present: 1, absent: 1, late: 1 });
  });
  test('percentText', () => {
    expect(percentText(91.7)).toBe('91.7%');
    expect(percentText(null)).toBe('No classes yet');
  });
});

describe('parseMarks', () => {
  test('accepts numbers, absent and decimals; rejects bad input with a plain message', () => {
    expect(parseMarks('86', 100)).toEqual({ ok: true, value: 86 });
    expect(parseMarks('', 100)).toEqual({ ok: true, value: null });
    expect(parseMarks('ab', 100)).toEqual({ ok: true, value: null });
    expect(parseMarks('AB', 100)).toEqual({ ok: true, value: null });
    expect(parseMarks('-4', 100)).toEqual({ ok: true, value: -4 });
    expect(parseMarks('72.5', 100)).toEqual({ ok: true, value: 72.5 });
    expect(parseMarks('101', 100)).toEqual({ ok: false, error: 'More than 100' });
    expect(parseMarks('-101', 100)).toEqual({ ok: false, error: 'Less than -100' });
    expect(parseMarks('1.234', 100)).toEqual({ ok: false, error: 'Use at most 2 decimals' });
    expect(parseMarks('abc', 100)).toEqual({ ok: false, error: 'Enter a number, or leave empty for absent' });
  });
});

describe('greeting uses IST', () => {
  test('morning, afternoon, evening', () => {
    expect(greeting(new Date('2026-12-17T03:00:00Z'))).toBe('Good morning');
    expect(greeting(new Date('2026-12-17T08:00:00Z'))).toBe('Good afternoon');
    expect(greeting(new Date('2026-12-17T13:00:00Z'))).toBe('Good evening');
  });
});

describe('openLink', () => {
  test('opens without giving the new page control of ours', () => {
    const opened = { opener: 'x' };
    const fakeWin = { open: vi.fn(() => opened) };
    expect(openLink('https://wa.me/1', fakeWin)).toBe(true);
    expect(fakeWin.open).toHaveBeenCalledWith('https://wa.me/1', '_blank');
    expect(opened.opener).toBeNull();
  });
  test('returns false when the pop-up is blocked', () => {
    expect(openLink('https://wa.me/1', { open: () => null })).toBe(false);
  });
});

test('message status labels', () => {
  expect(MESSAGE_STATUS_LABEL).toEqual({ sent: 'Sent', failed: 'Could not send', not_sent: 'Not sent' });
});

describe('scheduleLabel', () => {
  test('days and 12-hour time', () => {
    expect(scheduleLabel({ days: ['Mon', 'Wed', 'Fri'], time: '16:00' })).toBe('Mon, Wed, Fri · 4:00 PM');
    expect(scheduleLabel({ days: ['Sat'], time: '09:30' })).toBe('Sat · 9:30 AM');
    expect(scheduleLabel({ days: ['Sun'], time: '00:05' })).toBe('Sun · 12:05 AM');
    expect(scheduleLabel({ days: ['Tue'], time: '12:00' })).toBe('Tue · 12:00 PM');
  });
  test('days without a time, or a time without days', () => {
    expect(scheduleLabel({ days: ['Mon', 'Thu'], time: '' })).toBe('Mon, Thu');
    expect(scheduleLabel({ days: [], time: '18:15' })).toBe('6:15 PM');
  });
  test('empty or missing schedule gives empty text', () => {
    expect(scheduleLabel(null)).toBe('');
    expect(scheduleLabel(undefined)).toBe('');
    expect(scheduleLabel({ days: [], time: '' })).toBe('');
    expect(scheduleLabel({})).toBe('');
  });
});

describe('firstNotSent', () => {
  test('first parent with no log, else 0', () => {
    expect(firstNotSent([{ lastLog: { status: 'sent' } }, { lastLog: null }, { lastLog: null }])).toBe(1);
    expect(firstNotSent([{ lastLog: { status: 'sent' } }, { lastLog: { status: 'failed' } }])).toBe(0);
    expect(firstNotSent([{ lastLog: { status: 'sent' } }, { lastLog: { status: 'failed' } }, { lastLog: null }])).toBe(2);
    expect(firstNotSent([])).toBe(0);
  });
});
