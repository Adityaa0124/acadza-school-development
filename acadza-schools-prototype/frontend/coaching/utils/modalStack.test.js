import { test, expect } from 'vitest';
import { pushModal, isTopModal, tabTarget } from './modalStack';

test('only the topmost open modal handles keys; closing it gives control back', () => {
  const outer = {}; const inner = {};
  const closeOuter = pushModal(outer);
  const closeInner = pushModal(inner);
  expect(isTopModal(inner)).toBe(true);
  expect(isTopModal(outer)).toBe(false);
  closeInner();
  expect(isTopModal(outer)).toBe(true);
  closeOuter();
  expect(isTopModal(outer)).toBe(false);
});

test('Tab wraps from last to first and Shift+Tab from first (or from outside) to last', () => {
  const items = ['a', 'b', 'c'];
  expect(tabTarget(items, 'c', false)).toBe('a');
  expect(tabTarget(items, 'b', false)).toBeNull();
  expect(tabTarget(items, 'a', true)).toBe('c');
  expect(tabTarget(items, 'outside', true)).toBe('c');
  expect(tabTarget(items, 'outside', false)).toBe('a');
  expect(tabTarget([], 'a', false)).toBeNull();
});
