import type { Level } from '../entities/risk/level';

export type RoadSource = 'standard_link' | 'ngii_map' | 'none';

export interface CellScore {
  h3: string;
  /** 위험 방향 백분위 0~100. API는 100−안전점수, snapshot은 교통 모델. 최종 값이 없으면 null */
  percentile: number | null;
  level: Level | null;
  roadSource: RoadSource;
  status: 'ok' | 'no_data';
  /** 최종 v4 안전점수: 높을수록 안전. snapshot에는 없음 */
  safetyScore?: number | null;
  partial?: boolean;
  trafficLevel?: Level | null;
  fallLevel?: Level | null;
  emergencyMinutes?: number | null;
}

export interface Scores {
  datasetId: string;
  prediction?: { date?: string; requestedDate?: string; stale: boolean; quality?: string };
  /** 점수 파일 생성 시각(ISO, snapshot 모드만) */
  generatedAt?: string;
  cells: Map<string, CellScore>;
  /** off: 반영 안 함(스냅숏), on: 기상 가산 반영, no_data: 그 시각 관측 없음 */
  weather: 'off' | 'on' | 'no_data';
}

export type PoiType = 'cctv' | 'convenience' | 'lodging' | 'police' | 'fire';

export interface Poi {
  id: string;
  type: PoiType;
  name: string;
  lat: number;
  lng: number;
  detail?: Record<string, string | number>;
}

export interface PoiLayer {
  type: PoiType;
  /** pending: 아직 자료를 받지 못함(화면에 '준비 중') */
  status: 'ready' | 'pending';
  source: string;
  items: Poi[];
}

/** 응급실(응급의료기관). 레이어가 아니라 셀 시트 '가까운 도움'에만 쓴다 */
export interface EmergencyRoom {
  id: string;
  type: 'er';
  name: string;
  lat: number;
  lng: number;
  detail?: Record<string, string | number>;
}

export interface EmergencyList {
  status: 'ready' | 'pending';
  source: string;
  items: EmergencyRoom[];
}

export interface Course {
  id: string;
  name: string;
  /** 경로 선(coords) 하버사인 길이 */
  lengthKm: number;
  /** [lng, lat] */
  coords: [number, number][];
  /** 제주올레 공식 길이(km) */
  officialKm?: number;
  /** OpenStreetMap relation id */
  osmRelation?: number;
  /** OSM way를 이을 때 끊긴 곳 수와 가장 큰 간격(m). 끊긴 곳은 직선으로 이었다 */
  gaps?: number;
  maxGapM?: number;
}

export interface CourseList {
  status: 'ready' | 'pending';
  source: string;
  items: Course[];
}

export interface DataSource {
  mode: 'snapshot' | 'api';
  getScores(opts?: { at?: string }): Promise<Scores>;
  getPoi(type: PoiType): Promise<PoiLayer>;
  /** 응급실. 두 모드 모두 public/data/poi/er.json(백엔드에 응급실 자료가 없음) */
  getEmergency(): Promise<EmergencyList>;
  getCourses(): Promise<CourseList>;
}

/** public/data/scores.json (scripts/build-scores.mjs 생성물) */
export interface ScoresFile {
  datasetId: string;
  generatedAt: string;
  roadCodes: Record<string, string>;
  cells: Record<string, [number | null, number]>;
}

/** public/data/poi/<type>.json (scripts/build-poi.mjs 생성물). status가 없으면 ready로 본다 */
export interface PoiFile {
  type?: PoiType;
  status?: 'ready' | 'pending';
  source: string;
  /** 원본을 받은 날(YYYY-MM-DD) */
  fetchedAt?: string;
  items: Poi[];
}

/** public/data/poi/er.json */
export interface EmergencyFile {
  status?: 'ready' | 'pending';
  source: string;
  fetchedAt?: string;
  items: EmergencyRoom[];
}

/** public/data/courses.json (scripts/build-courses.mjs 생성물). status가 없으면 ready로 본다 */
export interface CourseFile {
  status?: 'ready' | 'pending';
  source: string;
  /** OSM 원본을 받은 날(YYYY-MM-DD) */
  fetchedAt?: string;
  items: Course[];
}
