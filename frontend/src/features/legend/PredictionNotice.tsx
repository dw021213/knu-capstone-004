import type { Scores } from '../../data/types';
export function PredictionNotice({ prediction }: { prediction?: Scores['prediction'] }) {
  if (!prediction) return null;
  return (
    <div
      role="status"
      style={{
        fontSize: '12px',
        lineHeight: 1.6,
        padding: '6px 10px',
        background: '#fff8e1',
        color: '#483700',
      }}
    >
      <span>예측 기준일: {prediction.date ?? '자료 없음'}</span>
      {prediction.stale && <span> · 선택한 날짜의 예측이 없어 이전 예측을 사용해요.</span>}
      {prediction.quality === 'partial_arrivals' && <span> · 입도객 입력 일부 결측</span>}
    </div>
  );
}
