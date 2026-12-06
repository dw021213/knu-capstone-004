import type { CellScore } from '../../data/types';
import { SAFETY_NAME } from '../../entities/risk/level';
export function FinalSafety({ cell }: { cell: CellScore }) {
  return (
    <section aria-label="최종 안전도">
      <p>
        <strong>안전점수 {cell.safetyScore?.toFixed(1) ?? '자료 없음'}</strong> · 높을수록 안전
      </p>
      <p>
        안전등급 {cell.level ? `${cell.level} · ${SAFETY_NAME[cell.level]}` : '자료 없음'} · 1등급이
        가장 안전
      </p>
      <p>
        교통 {cell.trafficLevel ? `${cell.trafficLevel}등급` : '자료 없음'} / 넘어짐·추락{' '}
        {cell.fallLevel ? `${cell.fallLevel}등급` : '자료 없음'}
      </p>
      {cell.partial && (
        <p>
          교통 자료가 없어 넘어짐·추락만 반영한 부분 지수예요. 종합 안전도와 직접 비교하지 마세요.
        </p>
      )}
      {cell.emergencyMinutes != null && (
        <p>119 출동·응급실 이송 주행시간 추정 {cell.emergencyMinutes.toFixed(1)}분</p>
      )}
      <p>기상과 응급 대응 여건을 반영한 상대적 지수이며 사고확률이 아니에요.</p>
    </section>
  );
}
