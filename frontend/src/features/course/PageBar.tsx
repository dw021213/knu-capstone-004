import { useNavigate } from 'react-router-dom';
import { previousPath } from '../../shared/page/historyTrail';
import styles from './PageBar.module.css';

/**
 * 코스 화면 위 막대: 뒤로 버튼 + 화면 제목(h1).
 * 바로 앞 기록이 상위 화면(fallback)이면 브라우저 뒤로와 같고, 아니면(탭을 바꿨거나 주소로 바로 들어왔으면)
 * fallback 으로 간다. 그래서 늘 상위 화면에 닿는다(목록 → 지도 홈, 상세 → 목록)
 */
export function PageBar({ title, fallback }: { title: string; fallback: string }) {
  const navigate = useNavigate();
  return (
    <div className={styles.bar}>
      <button
        type="button"
        className={styles.back}
        aria-label="뒤로"
        onClick={() => (previousPath() === fallback ? navigate(-1) : navigate(fallback))}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M10 3 5 8l5 5" />
        </svg>
      </button>
      <h1 className={styles.title}>{title}</h1>
    </div>
  );
}
