import { afterEach, expect, test } from 'vitest';
import { previousPath, recordHistory } from './historyTrail';

function at(idx: number, path: string) {
  window.history.replaceState({ idx }, '');
  recordHistory(path);
}

afterEach(() => window.history.replaceState(null, ''));

test('바로 앞 기록의 주소를 돌려준다', () => {
  at(0, '/');
  at(1, '/courses');
  at(2, '/courses?tab=mine');
  expect(previousPath()).toBe('/courses');
});

test('같은 번호로 새로 이동하면 옛 주소를 덮어쓴다', () => {
  at(0, '/');
  at(1, '/courses?tab=mine');
  at(1, '/courses/olle-1');
  at(2, '/courses/olle-1/x');
  expect(previousPath()).toBe('/courses/olle-1');
});

test('첫 기록이거나 번호가 없으면 null', () => {
  at(0, '/courses');
  expect(previousPath()).toBeNull();
  window.history.replaceState(null, '');
  expect(previousPath()).toBeNull();
});
