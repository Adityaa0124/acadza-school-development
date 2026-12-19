import { test, expect } from 'vitest';
import { toAppPath, fromAppPath } from './navigation';

test('LMS paths gain the /coaching prefix; school and absolute paths do not', () => {
  expect(toAppPath('/')).toBe('/coaching');
  expect(toAppPath('/students?q=ab')).toBe('/coaching/students?q=ab');
  expect(toAppPath('/coaching/fees')).toBe('/coaching/fees');
  expect(toAppPath('/login')).toBe('/login');
  expect(toAppPath('/dashboard')).toBe('/coaching/dashboard');
  expect(toAppPath('https://wa.me/1')).toBe('https://wa.me/1');
  expect(toAppPath('#top')).toBe('#top');
});

test('the current path is read back without the prefix or query', () => {
  expect(fromAppPath('/coaching')).toBe('/');
  expect(fromAppPath('/coaching/students/1?tab=fees')).toBe('/students/1');
});
