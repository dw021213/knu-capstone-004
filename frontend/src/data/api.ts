import { createSnapshotSource } from './snapshot';
import type {
  CellScore,
  DataSource,
  EmergencyList,
  EmergencyRoom,
  Poi,
  PoiLayer,
  PoiType,
  RoadSource,
  Scores,
} from './types';

// 최종 v4: 서버의 고정 경계 등급과 안전점수를 사용한다. legacy risk_*와 섞지 않는다.
interface GridProperties {
  h3: string;
  road_source?: string | null;
  p_combined_gh_safety?: number | null;
  p_combined_gh_level?: number | null;
  p_traffic_gh_level?: number | null;
  p_fall_gh_level?: number | null;
  p_gh_minutes?: number | null;
  p_scope?: string;
}
interface GridResponse {
  weather?: { status?: 'ok' | 'no_data' | 'off' };
  v4?: {
    status?: string;
    prediction_date?: string;
    requested_date?: string;
    stale?: boolean;
    data_quality?: string;
    model_id?: string;
  };
  features: { properties: GridProperties }[];
}
const validScore = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 100;
function grade(x: unknown): CellScore['level'] {
  return typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 5
    ? (x as CellScore['level'])
    : null;
}

interface FacilitiesResponse {
  features: {
    geometry: { coordinates: [number, number] };
    properties: {
      id: number | string;
      ext_id?: string | null;
      name: string;
      address?: string | null;
      detail?: Record<string, string | number> | null;
      source?: string | null;
    };
  }[];
}

const WEATHER: Record<string, Scores['weather']> = { ok: 'on', no_data: 'no_data', off: 'off' };

const ROAD: Record<string, RoadSource> = {
  ITS_standard_nodelink: 'standard_link',
  NGII_digital_map: 'ngii_map',
};

/** 프론트 시설 종류 → 백엔드 /api/facilities?type= */
const FACILITY_TYPE: Record<PoiType, string> = {
  cctv: 'cctv',
  convenience: 'convenience',
  lodging: 'lodging',
  police: 'police',
  fire: 'fire_station',
};

const FACILITIES_SOURCE = '백엔드 /api/facilities';

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} 응답 ${res.status}`);
  return (await res.json()) as T;
}

type Facility = FacilitiesResponse['features'][number];

/** 스냅숏 파일과 같은 모양으로 바꾼다. id 는 백엔드 ext_id(= 스냅숏 id), 119 는 ext_id 가 이름이라 fire-<id> */
function toPoint(prefix: string, { geometry, properties: p }: Facility) {
  const id = prefix === 'fire' || !p.ext_id ? `${prefix}-${p.id}` : p.ext_id;
  const detail = { ...(p.detail ?? {}), ...(p.address ? { address: p.address } : {}) };
  return {
    id,
    name: p.name,
    lng: geometry.coordinates[0],
    lat: geometry.coordinates[1],
    ...(Object.keys(detail).length ? { detail } : {}),
  };
}

/**
 * 백엔드(VITE_API_BASE)를 부른다. 격자·시설·응급실은 백엔드에서 받는다.
 * 데이터 버전(datasetId)은 격자 응답에 없어 같은 버전의 스냅숏 점수 파일에서 붙이고, 코스는 스냅숏 파일을 쓴다.
 */
export function createApiSource(apiBase = '', snapshotBase = ''): DataSource {
  const snapshot = createSnapshotSource(snapshotBase);
  const facilities = (type: string) =>
    getJson<FacilitiesResponse>(`${apiBase}/api/facilities?type=${type}`);
  return {
    mode: 'api',
    async getScores(opts?: { at?: string }): Promise<Scores> {
      const params = new URLSearchParams({ weather: 'on' });
      if (opts?.at) params.set('at', opts.at);
      const grid = await getJson<GridResponse>(`${apiBase}/api/grid?${params}`);

      const cells = new Map<string, CellScore>();
      for (const { properties: p } of grid.features) {
        const roadSource = ROAD[p.road_source ?? ''] ?? 'none';
        const score = validScore(p.p_combined_gh_safety) ? p.p_combined_gh_safety : null;
        const level = grade(p.p_combined_gh_level);
        const available = score !== null && level !== null;
        cells.set(p.h3, {
          h3: p.h3,
          roadSource,
          safetyScore: available ? score : null,
          // 기존 소비자의 위험 방향 백분위. 등급 재계산에는 사용하지 않는다.
          percentile: available ? Number((100 - score).toFixed(6)) : null,
          level: available ? level : null,
          status: available ? 'ok' : 'no_data',
          partial: p.p_scope === 'fall_only_partial',
          trafficLevel: grade(p.p_traffic_gh_level),
          fallLevel: grade(p.p_fall_gh_level),
          emergencyMinutes:
            typeof p.p_gh_minutes === 'number' &&
            Number.isFinite(p.p_gh_minutes) &&
            p.p_gh_minutes >= 0
              ? p.p_gh_minutes
              : null,
        });
      }
      return {
        // 백엔드 risk.version(traffic_weather_v1)은 데이터 버전이 아니라서 쓰지 않는다
        datasetId: grid.v4?.model_id ?? '',
        prediction: {
          date: grid.v4?.prediction_date,
          requestedDate: grid.v4?.requested_date,
          stale: grid.v4?.stale === true,
          quality: grid.v4?.data_quality,
        },
        cells,
        weather: WEATHER[grid.weather?.status ?? 'no_data'] ?? 'no_data',
      };
    },
    async getPoi(type: PoiType): Promise<PoiLayer> {
      const { features } = await facilities(FACILITY_TYPE[type]);
      if (features.length === 0) return { type, status: 'pending', source: '', items: [] };
      const items: Poi[] = features.map((f) => ({ ...toPoint(type, f), type }));
      return {
        type,
        status: 'ready',
        source: features[0].properties.source ?? FACILITIES_SOURCE,
        items,
      };
    },
    async getEmergency(): Promise<EmergencyList> {
      const { features } = await facilities('er');
      if (features.length === 0) return { status: 'pending', source: '', items: [] };
      const items: EmergencyRoom[] = features.map((f) => ({ ...toPoint('er', f), type: 'er' }));
      return { status: 'ready', source: features[0].properties.source ?? FACILITIES_SOURCE, items };
    },
    getCourses: () => snapshot.getCourses(),
  };
}
