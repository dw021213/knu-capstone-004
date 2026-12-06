import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// 브라우저 기록 위치(react-router 가 history.state.idx 에 적는 번호) → 그 자리의 주소.
// 화면 뒤로 버튼이 '바로 앞 기록이 상위 화면인지' 보는 데 쓴다. 앱을 연 뒤의 기록만 안다.
const trail = new Map<number, string>();

function historyIdx(): number | null {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' ? idx : null;
}

/** 지금 기록 위치에 주소를 적는다. 새로 이동하면 같은 번호의 옛 주소를 덮어쓴다 */
export function recordHistory(path: string) {
  const idx = historyIdx();
  if (idx !== null) trail.set(idx, path);
}

/** 바로 앞 기록의 주소. 모르면 null (주소로 바로 들어왔거나 앱 밖에서 온 경우) */
export function previousPath(): string | null {
  const idx = historyIdx();
  return idx ? (trail.get(idx - 1) ?? null) : null;
}

/** 라우터 안쪽에 한 번 둔다: 화면이 바뀔 때마다 기록 위치와 주소를 적는다 */
export function HistoryTrail() {
  const { pathname, search } = useLocation();
  useEffect(() => recordHistory(pathname + search), [pathname, search]);
  return null;
}
