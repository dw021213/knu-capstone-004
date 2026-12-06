import { useId, useState } from 'react';
import { LEVEL_NAME, SAFETY_NAME, type Level } from '../../entities/risk/level';
import type { DataSource, Scores } from '../../data/types';
import { dotDate, kstNow } from '../date/kst';
import { isWide } from '../../app/useBreakpoint';
import { PredictionNotice } from './PredictionNotice';
import styles from './Legend.module.css';

const LEVELS_UP: Level[] = [1, 2, 3, 4, 5];
const LEVELS_DOWN: Level[] = [5, 4, 3, 2, 1];

// snapshot 값은 기상 미반영 공간 점수, api 값은 백엔드 기상 가산이 들어간 값(docs/DATA_SOURCES.md)
const BASIS: Record<DataSource['mode'], string> = {
  snapshot: '교통사고 도로 모델 · 날짜와 무관한 공간 점수',
  api: '교통·넘어짐 v4 모델 · 기상·응급 대응 반영',
};

/** api 모드에서 기상 가산이 빠진 경우의 범례 아래 안내. 백엔드 weather.status 기준(ok | no_data | off) */
function weatherNotice(mode: DataSource['mode'], weather: Scores['weather'] | undefined) {
  if (mode !== 'api') return null;
  if (weather === 'no_data') return '날씨 미반영 · 이 시각 관측 없음';
  if (weather === 'off') return '날씨 미반영';
  return null;
}

/** 점수 파일 생성 시각 → '점수 기준 2026.10.12 생성'(서울 날짜). 읽을 수 없으면 null */
function basisTime(generatedAt: string | undefined): string | null {
  if (!generatedAt) return null;
  const t = new Date(generatedAt);
  if (Number.isNaN(t.getTime())) return null;
  return `점수 기준 ${dotDate(kstNow(t).date)} 생성`;
}

interface LegendProps {
  mode: DataSource['mode'];
  prediction?: Scores['prediction'];
  /** snapshot 점수 파일의 생성 시각(ISO). api 모드는 at 시각 기준이라 적지 않는다 */
  generatedAt?: string;
  /** 점수를 받는 동안: 눌러도 펼치지 않는다 */
  disabled?: boolean;
  /** 받은 점수의 기상 반영 상태(api 모드) */
  weather?: Scores['weather'];
}

export function Legend({ mode, generatedAt, disabled = false, weather, prediction }: LegendProps) {
  const [open, setOpen] = useState(isWide);
  const time = mode === 'snapshot' ? basisTime(generatedAt) : null;
  const notice = weatherNotice(mode, weather);
  // 가산이 빠졌으면 '기상 가산 반영'이라고 적지 않는다
  const basis =
    mode === 'api' ? (notice ? '교통·넘어짐 v4 모델 · 응급 대응 반영' : BASIS.api) : BASIS.snapshot;
  const listId = useId();

  return (
    <section className={styles.legend} data-testid="legend" aria-label="위험도 범례">
      <button
        type="button"
        className={styles.head}
        aria-expanded={open}
        aria-controls={listId}
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) setOpen((o) => !o);
        }}
      >
        <span className={styles.ramp}>
          {LEVELS_UP.map((lv) => (
            <span key={lv} className={styles.swatch} data-level={lv}>
              {lv}
            </span>
          ))}
        </span>
        {/* 보이는 숫자가 이름 앞에 오게 aria-label 대신 숨김 글자로 이름을 붙인다 */}
        <span className="sr-only"> 위험도 범례</span>
        <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 6 8 10.5 12.5 6" />
        </svg>
      </button>
      <div id={listId} className={styles.body} hidden={!open}>
        <ul className={styles.rows}>
          {LEVELS_DOWN.map((lv) => (
            <li key={lv} className={styles.row} data-testid="legend-level">
              <span className={styles.swatch} data-level={lv}>
                {lv}
              </span>
              <span>{mode === 'api' ? SAFETY_NAME[lv] : LEVEL_NAME[lv]}</span>
            </li>
          ))}
        </ul>
        <p className={styles.row}>
          <span
            className={`${styles.swatch} ${styles.hatch}`}
            data-testid="legend-no-data-swatch"
            aria-hidden="true"
          />
          <span>
            {mode === 'api'
              ? '교통 자료 없음: 넘어짐만 반영한 부분 지수'
              : '데이터 부족(도로 자료 미확인)'}
          </span>
        </p>
        <p className={styles.basis}>{basis}</p>
        {mode === 'api' && <p>안전점수는 높을수록 안전 · 1등급이 가장 안전</p>}
        {time && <p className={styles.time}>{time}</p>}
      </div>
      <PredictionNotice prediction={prediction} />
      {/* 접혀 있어도 보이게 본문 밖, 범례 맨 아래에 둔다 */}
      {notice && (
        <p className={styles.weather} data-testid="weather-notice">
          {notice}
        </p>
      )}
    </section>
  );
}
