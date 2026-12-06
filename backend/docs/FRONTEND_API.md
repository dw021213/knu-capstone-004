# 프론트 연동 API 가이드

제주 위험도 지도 프론트가 백엔드에서 데이터를 받아 오는 방법을 정리한 문서다.
좌표·격자·위험도·시설은 모두 백엔드 DB 에 있으니 프론트는 **아래 API 를 호출해서 받은 데이터를 그리기만** 하면 된다.

- 주소: 로컬 `http://localhost:8080` / 운영 `https://{백엔드 도메인}` (deploy/DEPLOY.md)
- 모든 요청은 `GET`, 응답은 JSON / GeoJSON(UTF-8)
- CORS 허용 (운영에서는 `CORS_ORIGINS` 에 프론트 주소를 넣는다)
- 좌표는 GeoJSON 표준 **[경도, 위도]**

> **2026-12-06 변경 — 그 시각 기상 관측이 아직 없으면 최근 2시간 안의 최신 관측을 씀**
> AWS 정시 관측은 정시 몇 분 뒤에 들어와서, "지금 시각"을 요청하면 매시 초반에 `weather.status = no_data` 였다. 이제 요청 시각 관측이 없으면 1·2시간 전 관측으로 판별한다.
> 응답 `weather.observed_at`(실제 쓴 관측 시각, KST), `weather.fallback_hours`(0 = 요청 시각 그대로). 2시간 안에도 없으면 예전처럼 `no_data`.

> **2026-12-06 변경 — `/api/grid` 의 `risk_percentile`·`risk_level`(=`hazard_*`)이 v4 값으로 (프론트 수정 없이 v4 반영)**
> `risk_percentile` = v4 종합 위험 `p_combined_gh`(교통+넘어짐, 결빙 배율·골든아워 반영)의 전체 기간 백분위를 **예전 눈금**으로 편 값(0→0, 10→10, 35→30, 65→70, 90→90, 100→100).
> 그래서 예전처럼 10·30·70·90 으로 끊으면 **행안부 등급 `p_combined_gh_level` 과 같다** (1 위험 매우 낮음 = 매우 안전 … 5 매우 높음 = 매우 위험). 등급 경계에 걸리지 않게 소수 둘째 자리 **버림**.
> 교통 모델 없는 1,402셀은 예전처럼 `null`(데이터 부족). v4 예측이 아예 없으면 예전 값. 응답 `risk.percentile_source` = `v4`|`legacy`.
> 예전 값은 `risk_percentile_legacy`·`risk_level_legacy`. 서버 `.env` 에 `RISK_PERCENTILE_SOURCE=legacy` 면 예전으로 되돌아간다. `risk_score` 는 예전 값 그대로(쓰지 말 것). `/api/cells` 는 안 바뀜.
> 안전 점수(0~100, 높을수록 안전)는 `p_combined_gh_safety`. "상위 N%" 문구는 펴진 눈금이라 중간 구간에서 몇 %p 어긋날 수 있다.

> **2026-11-23 추가 — `GET /api/weather/live` 좌표별 현재 날씨 (yoon-0409, 위험도와 별개)**
> 지도에서 누른 좌표의 기상청 초단기실황(5km 격자). 아래 해당 절 참고. 키는 `KMA_SERVICE_KEY`(공공데이터포털), 위험도 기상(결빙 배율)은 계속 `KMA_APIHUB_KEY` AWS 관측.

> **2026-11-23 변경 — v4 등급을 행안부 안전등급 방식으로, 안전 점수 `p_*_safety` 추가**
> 등급 비율을 **10/25/30/25/10**(행정안전부 예규 「안전지수 운영 및 활용 지침」 제8조)으로 바꿨다 → 경계 = 전체 기간(5,027일) 분포 10·35·65·90 백분위.
> 등급 이름: **1 매우 안전 · 2 안전 · 3 보통 · 4 위험 · 5 매우 위험** (번호 방향은 그대로, 행안부처럼 1 = 가장 안전).
> 새 필드 `p_traffic_safety`·`p_fall_safety`·`p_combined_safety`·`p_*_gh_safety` = **안전 점수 0~100 (높을수록 안전)** = 100 − 전체 기간 참조 분포 백분위. 90+ 매우 안전 · 65~90 안전 · 35~65 보통 · 10~35 위험 · <10 매우 위험 (등급과 맞물림). `/api/cells` 의 `v4` 에는 `*_safety`.
> 교통 모델 없는 셀(`p_scope=fall_only_partial`)은 종합 안전 점수가 **실제보다 높게(안전하게)** 나온다 → 구분 표시 필요.

> **2026-11-18 추가 — 골든아워(119 + 응급실) 반영 `p_*_gh` (기존 p_* 값 변화 없음)**
> T = 119안전센터→셀 + 셀→응급실 도로 주행시간(편도 합, 분) = `p_gh_minutes`. 배율 `p_gh_rr` = 1.04^((min(max(T,4),60) − 4)/10) (×1.00~×1.25, Gauss 2019 중증외상 10분 지연당 사망 OR 1.04, 60분 골든아워).
> `p_traffic_gh`·`p_fall_gh`·`p_combined_gh` = 1 − (1 − q)^(기상 배율 × 골든아워 배율), 등급 `p_*_gh_level`(같은 5,027일 참조에 배율을 곱해 낸 고정 경계 `v4.levels.cuts.*_gh`).
> **출동 확률이 아니라 '출동 확률 × 중증 결과 배율' 지수**다. 순수 확률은 그대로 `p_*`. `/api/cells` 의 `v4` 에도 `gh_minutes`·`gh_rr`·`*_gh`·`*_gh_level`. 2026-11-04 기준 종합 등급이 바뀌는 셀은 116개(약 3%).

> **2026-11-18 추가 — v4 등급 `p_*_level` (전체 기간 고정 경계)**
> `/api/grid` 에 `p_traffic_level`·`p_fall_level`·`p_combined_level`(기상 반영 후)·`p_combined_base_level`(반영 전), 1~5 (1 매우 낮음 · 2 낮음 · 3 보통 · 4 높음 · 5 매우 높음). **v4 색은 이 값으로 칠한다.**
> 경계는 2013-01-30~2026-11-04 **모든 날짜**의 v4 예측(5,027일) 분포 10·30·70·90 백분위로 **고정** — 날마다 다시 줄 세우지 않으므로 결빙 배율이 붙거나 관광객이 많은 날엔 높은 등급 셀이 늘어난다.
> 경계값은 `/api/risk/meta` → `v4.levels.cuts` (`config/v4_levels.json`). `/api/cells` 의 `v4` 에는 `traffic_level`·`fall_level`·`combined_level`·`combined_base_level`.
> `p_scope = fall_only_partial` 셀의 `p_combined_level` 은 교통이 빠진 부분 지수라 낮게 나올 수 있다 → 빗금·테두리 등으로 구분 권장. 교통 없는 셀의 `p_traffic_level` 은 `null`.

> **2026-11-17 추가 — 교통·넘어짐 보정 확률 v4 (기존 값 변화 없음)**
> ML 전달본 `jeju-risk-backend-v4` 의 확률을 **새 필드 `p_*`** 로 내려준다. 기존 `risk_*`(교통 백분위)·`fall_*`(넘어짐 백분위)는 그대로.
>
> | `/api/grid` 필드 | 뜻 |
> |---|---|
> | `p_traffic` | 그날 그 셀에 교통사고 출동이 1건 이상 있을 확률 추정 (0~1). 교통 모델 없는 셀은 `null` = **미제공**(위험 0 아님) |
> | `p_fall` | 넘어짐·추락 출동 1건 이상 확률 추정 (0~1) |
> | `p_combined` | `p_traffic + p_fall` = **종합 위험지수 (0~2, 확률 아님)**. 1 로 자르지 않는다 |
> | `p_scope` | `traffic_and_fall` / `fall_only_partial`(교통 없음 → 넘어짐만의 **부분 지수**) |
> | `p_*_base` | 기상 반영 전 값 |
> | `p_weather_rr` | 그 셀 기상 사고 배율 `{traffic, fall}` (1 = 영향 없음) |
> | `p_fall_quality` | `partial_arrivals` 면 입도객 자료 일부 결측 → 숨기지 말고 표시 |
>
> 최상위 `v4` = `{status, prediction_date, stale, model_id, data_quality}`. `at` 날짜 예측이 없으면 그 전 최근 예측 + `stale=true`. 하나도 없으면 `status:"none"` 이고 `p_*` 는 모두 `null`.
> `/api/cells/{h3}` 에는 `v4` 객체(`traffic`, `fall`, `combined`, `*_base`, `scope`, `weather_rr` + 위 요약).
> 기상 반영: 확률 q → `1 − (1 − q)^배율`. 배율은 7년 구급출동 분석 — **결빙**(최근 24시간 최저 ≤0℃: 교통 ×1.12·넘어짐 ×1.33, ≤−2℃: ×1.35·×1.58). 호우는 1(근거 없음).
> 확률 값이 아주 작다(셀 대부분 0.001~0.08). 등급·색은 `p_*_level`(위 2026-11-18 박스)을 쓴다 — 확률 값에 백분위용 경계(10/30/70/90)를 직접 대지 말 것. 이름은 '종합 위험지수'로 표시하고 '사고 확률 %' 로 쓰지 않는다.

> **2026-11-09 변경 — 안전시설 지수에서 CCTV 제외, 주행시간 실제 도로 기준**
> `safety_score` 는 경찰서·편의점·119·응급실 **4종**(각 0.25) 평균, `safety_detail` 에 `cctv` 키가 없다(CCTV 자료 지역별 누락이 커서). CCTV 마커(`/api/facilities?type=cctv`)는 그대로.
> 119·응급실 `nearest_drive_min`·`fire_station_drive_min` 은 실제 도로(OSRM) 기준. `/api/cells` facilities 에 `nearest_road_m`·`nearest_name`·`drive_source` 추가.

> **2026-11-08 추가 — 넘어짐·추락 위험도 (기존 값 변화 없음)**
> `/api/grid` 에 `fall_score`·`fall_percentile`·`fall_level`, 최상위 `fall` 추가. `/api/cells` 에 `fall` 객체 추가.
> 교통사고(`risk_*`)와 **별개 지도 층**이다. 두 백분위를 평균내거나 섞지 말 것(교통은 도로 2,249셀, 넘어짐은 전체 3,651셀 기준).
> 입도객 수에 따라 **날짜마다 바뀐다**: `at` 날짜의 예측을 쓰고, 없으면 그 전 최근 예측을 쓰며 `fall.stale=true`.
> `fall.data_quality` 가 `partial_arrivals` 면 입도객 원자료 일부 결측 → 화면에 "입도객 자료 일부 누락" 같은 표시를 숨기지 말 것.
>
> **2026-11-03 추가 — 인근 안전시설 지수 (기존 값 변화 없음)**
> `/api/grid`·`/api/cells` 에 `safety_score`(0~1, 높을수록 경찰서·CCTV·편의점·119·응급실이 가까움), `safety_detail`(시설별 값·점수), `safety_cut` 추가.
> 기본은 표시만 하고 위험도는 그대로다. `?safety=on` 을 붙일 때만 `risk_*` 에서 `0.1 × safety_score` 를 뺀다. 규칙은 `/api/risk/meta` 의 `safety`.
>
> **2026-10-17 변경 (`traffic_weather_v1`) — 프론트 반영 필요**
> 1. **유동인구(고립도)를 완전히 뺐다.** 응답에서 `isolation`, `population`, `hourly`, `condition`·`hour` 관련 값이 없어졌다.
>    `condition`, `hour` 쿼리는 무시된다. 시각은 `at` 하나로 정한다(기상 판별용).
> 2. **색은 `risk_percentile`**(모델 + 기상 가산), **가산 전 값은 `base_percentile`**. 둘이 짝이다.
>    `hazard_percentile`·`hazard_level` 은 `risk_*` 와 같은 값으로 당분간 남겨 둔다(지금 프론트 코드 호환). 새 코드는 `risk_*` 를 쓴다.
> 3. `/api/grid` 에 `road_source`(도로 자료 출처), `facility_counts`(셀 안 시설 수) 추가.
> 4. `/api/facilities?type=` 에 `cctv`, `convenience`, `lodging`, `police`, `er` 추가 (프론트 POI 파일과 같은 원천, `ext_id` = 프론트 `id`).
> 5. 기상 가산은 **호우 경보급일 때만 +0.15** (규칙 v4). 나머지 항목은 기준을 넘어도 표시만 한다(가산 0).

## 위험도는 어떻게 만드나 (`traffic_weather_v1`)

```
최종 위험점수 = min(1, 모델 위험점수 + 기상 가산)
  모델 위험점수 = 위험 모델 백분위 / 100   (지금은 교통사고 도로 모델 하나, 재난·범죄는 추가 예정 → 평균)
  기상 가산     = 그 시각 가장 가까운 AWS 지점이 호우 경보급(3시간 90mm 또는 12시간 180mm 이상)이면 +0.15
순위·등급      = 가산 전 모델 점수 분포에 대어 다시 매김 (가산되면 실제로 순위가 올라감)
```

| 구성 | 자료 | 비고 |
|---|---|---|
| 모델 위험점수 | ML 팀 **도로 전용 CatBoost 깊이 8, 우도·추자도 포함** (`jeju_h3_r8_road_d8_its20260914_ngii2025_v2`, 본섬 표준노드링크 2026-09-14 / 섬 수치지도 2025) | 날짜와 무관한 고정값. 도로 있는 2,249셀만 점수 있음 |
| 기상 가산 | 기상청 API허브 AWS 정시 관측 (제주 43개 지점, 서버가 15분마다 수집) | 관측 기반. 미래 시각에는 관측이 없어 가산 0 |

- 기상 가산값 근거: 2021 교통사고 구급신고에서 호우 경보급 격자·일의 사고율이 평소의 2.11배 → 모델 점수 0.15점과 같은 효과 (`config/weather_rules.json` 의 `evidence`).
- 도로 자료가 없는 셀(1,402개)은 위험도가 **null** → "도로 자료 없음"으로 표시. 안전하다는 뜻이 아니다.

## 한눈에 보기

| # | 호출 | 언제 | 필수 |
|---|---|---|---|
| ① | `GET /api/risk/meta` | 페이지 처음 열 때 | ✅ |
| ② | `GET /api/grid?at={시각}&weather={on/off}` | 처음 지도 그릴 때, 시각 바꿀 때 | ✅ |
| ③ | `GET /api/cells/{h3}?at={시각}&weather={on/off}` | 셀 클릭할 때 | ✅ |
| ④ | `GET /api/facilities?type={시설종류}` | 시설 마커 그릴 때 | 선택 |

| 자리 | 형식 | 예 |
|---|---|---|
| `{시각}` | `YYYY-MM-DDTHH:MM` (KST, 생략 시 지금). 분은 버리고 정시로 판별 | `2026-10-17T14:00` |
| `{on/off}` | 기상 가산 (생략 시 on) | `off` |
| `{h3}` | 15자리 문자열 (숫자로 바꾸지 말 것) | `8830d1cf3bfffff` |
| `{시설종류}` | ④의 표 (생략하면 전부) | `cctv` |
| `bbox` (선택) | `minLng,minLat,maxLng,maxLat` 로 범위 제한 | `126.4,33.2,126.7,33.4` |

---

## ① `GET /api/risk/meta` — 위험도 설명

```json
{
  "version": "traffic_weather_v1",
  "computed_at": "2026-10-13T11:07:58Z",
  "legend": "제주 상대 위험 순위 (도로 격자 기준)",
  "formula": "최종 = min(1, 모델 위험점수 + 기상 가산). …",
  "fields": "risk_* = 기상 가산 반영(지도 색), base_* = 가산 전 모델 점수, weather_bonus = 가산점",
  "hazards": [
    { "hazard": "traffic", "name": "교통사고", "label": "도로 특성 기반 상대 교통사고 위험도",
      "dataset_id": "jeju_h3_r8_road_d8_its20260914_ngii2025_v2", "snapshot_date": "2026-09-14",
      "limitations": ["…ML 팀 제한사항(영문)…"] }
  ],
  "hazards_planned": ["traffic", "disaster", "crime"],
  "levels": [
    { "level": 5, "label": "매우 높음", "min_percentile": 90 },
    { "level": 4, "label": "높음",     "min_percentile": 70 },
    { "level": 3, "label": "보통",     "min_percentile": 30 },
    { "level": 2, "label": "낮음",     "min_percentile": 10 },
    { "level": 1, "label": "매우 낮음", "min_percentile": 0 }
  ],
  "weather": { "rules": { "version": "weather_rules_v4", "rules": ["…항목별 기준·가산·근거…"] },
               "observations": [{ "source": "apihub", "from": "…", "to": "…", "rows": 1153 }], "…": "…" },
  "no_data": "…", "notes": ["…"]
}
```

| 필드 | 쓰는 곳 |
|---|---|
| `legend`, `levels` | 범례 제목, 등급 이름·경계 |
| `hazards[].snapshot_date` | 출처 표기 |
| `weather.rules` | "기상 기준" 안내 (항목별 `evidence` 에 근거 수치) |
| `version` | 화면 하단 버전 표기 |

---

## ② `GET /api/grid?at={시각}&weather=on` — 격자 + 위험도

H3 육각형 3,651개(추자도 포함)의 도형과 그 시각의 위험도를 GeoJSON FeatureCollection 으로 준다.

```json
{
  "type": "FeatureCollection",
  "risk": { "version": "traffic_weather_v1", "legend": "제주 상대 위험 순위 (도로 격자 기준)" },
  "weather": { "on": true, "at": "2021-09-14T09:00", "status": "ok", "rules_version": "weather_rules_v4",
               "max_bonus": 0.3, "stations_observed": 33, "stations_alerted": 15, "sources": ["kma_csv"] },
  "features": [
    {
      "type": "Feature",
      "geometry": { "type": "Polygon", "coordinates": [[[126.70, 33.27], "…"]] },
      "properties": {
        "h3": "8830d1580bfffff",
        "risk_score": 0.6658, "risk_percentile": 66.56, "risk_level": 3,
        "base_score": 0.5158, "base_percentile": 51.58, "base_level": 3,
        "weather_bonus": 0.15,
        "weather_alerts": [{ "key": "heavy_rain", "label": "호우", "level": "warning", "metric": "rain_3h", "value": 96.5, "bonus": 0.15 }],
        "weather_stn": 885,
        "traffic_percentile": 51.58, "has_road": true, "road_source": "ITS_standard_nodelink",
        "facility_counts": { "cctv": 3, "convenience": 1 },
        "fire_station_dist_m": 1642, "fire_station_drive_min": 3.2, "fire_station_k1": 0,
        "safety_score": 0.481, "safety_cut": 0,
        "safety_detail": { "police": { "value": 6030.1, "score": 0 },
                           "convenience": { "value": 760.2, "score": 0.74 }, "fire_station": { "value": 3.2, "score": 1 },
                           "er": { "value": 68.2, "score": 0 } },
        "hazard_percentile": 66.56, "hazard_level": 3
      }
    }
  ]
}
```

| 필드 | 뜻 | 프론트에서 |
|---|---|---|
| `h3` | 셀 ID. 다른 API 와 연결하는 키 | D3 data key, ③ 호출 |
| **`risk_percentile`**, `risk_level` | **최종 위험 순위 0~100 · 등급 1~5** (기상 가산 반영). 자료 없으면 null | **셀 색** |
| `risk_score` | 최종 점수 0~1 | 부가 표시 |
| **`base_percentile`**, `base_level`, `base_score` | **기상 가산 전** 모델 순위·등급·점수 | "기상 때문에 올랐다" 비교 |
| `weather_bonus` | 기상 가산점 (지금 규칙은 0 또는 0.15) | 툴팁·배지 |
| `weather_alerts` | 기준 초과 항목 `[{key, label, level(advisory/warning), metric, value, bonus}]`. `bonus` 0 이면 표시만 | 경고 아이콘·문구 |
| `weather_stn` | 연결된 AWS 지점 번호 | 참고 |
| `traffic_percentile` | 교통사고(도로) 모델 백분위 | 상세 패널 |
| `has_road` | 도로 자료가 있는지 | `false` 면 "도로 자료 없음" |
| `road_source` | `ITS_standard_nodelink`(본섬 표준노드링크 2026-09-14) / `NGII_digital_map`(우도·추자도 수치지도 2025) / `no_mapped_road` | 출처 칩 |
| `facility_counts` | 셀 안 시설 수 `{type: 개수}` (0 은 생략, 종류는 ④) | "주변 시설" |
| `fire_station_*` | 가장 가까운 119 직선거리(m)·예상 주행시간(분, 2026-11-09부터 실제 도로 기준)·인접 119 수 | 참고 |
| `safety_score` | 인근 안전시설 지수 0~1 (높을수록 안전). 경찰서·편의점·119·응급실 4종 동일 가중 평균 (2026-11-09 CCTV 제외, safety_rules_v2) | "주변 안전시설" 게이지 |
| `safety_detail` | 시설별 `{value, score}`. value 는 police·convenience 최근접 거리(m), fire_station·er 예상 주행(분, 실제 도로) | 상세 패널 |
| `safety_cut` | 위험도에서 뺀 값 (`?safety=on` 아니면 0, 도로 없는 셀 null) | 참고 |
| `fall_score` | 넘어짐·추락 모델 원점수 (확률 아님) | 참고 |
| `fall_percentile`, `fall_level` | 넘어짐·추락 순위(0~100, 전체 3,651셀)·등급(1~5, 경계 같음). 예측이 없으면 null | "넘어짐" 지도 층 색 |
| `hazard_percentile`, `hazard_level` | `risk_*` 와 같은 값 (예전 코드 호환용, 곧 삭제) | 쓰지 않기 |

최상위 `fall`: `{status, requested_date, prediction_date, stale, data_quality, model_id, run_id, generated_at}`.
`status` 가 `none` 이면 그 날짜 이전 예측이 하나도 없음(전부 null, 안전하다는 뜻 아님). `stale=true` 면 다른 날 예측이라 날짜를 함께 표시.

최상위 `safety`: `{on, alpha, status, rules_version}`. 시설별 기준(만점·0점 거리)은 `/api/risk/meta` 의 `safety.items`.

최상위 `weather.status`: `ok` 관측 있음 / `no_data` 그 시각 관측 없음(가산 0, 안전하다는 뜻 아님) / `off` 가산 끔.

---

## ③ `GET /api/cells/{h3}?at={시각}&weather=on` — 셀 상세

```json
{
  "h3": "8830d158abfffff",
  "center": [126.70, 33.27],
  "risk": { "score": 1, "percentile": 100, "level": 5,
            "base_score": 0.907, "base_percentile": 90.71, "base_level": 5,
            "weather_bonus": 0.15, "hazards_used": ["traffic"], "version": "traffic_weather_v1" },
  "weather": { "stn": 885, "name": "강정", "mountain": false, "dist_m": 2100, "status": "ok", "at": "2021-09-14T09:00",
               "metrics": { "temp": 24.1, "wind": 6.2, "rain_1h": 30.5, "rain_3h": 96.5, "rain_12h": 150.0, "humidity": 98, "…": "…" },
               "alerts": [{ "key": "heavy_rain", "label": "호우", "level": "warning", "bonus": 0.15, "…": "…" }], "bonus": 0.15 },
  "hazards": { "traffic": { "label": "도로 특성 기반 상대 교통사고 위험도", "percentile": 90.71, "available": true,
                            "dataset_id": "…", "snapshot_date": "2026-09-14",
                            "detail": { "road_source": "ITS_standard_nodelink", "road_snapshot_date": "2026-09-14" } } },
  "facilities": { "cctv": { "count_in_cell": 3, "count_k1": 9, "nearest_dist_m": 120, "nearest_drive_min": 0.2 },
                  "fire_station": { "count_in_cell": 0, "count_k1": 1, "nearest_dist_m": 840, "nearest_drive_min": 2.1,
                                    "nearest_road_m": 1120, "nearest_name": "OO119안전센터", "drive_source": "osrm" } }
}
```

- 도로 자료 없는 셀은 `risk` 가 `null`.
- `fall`: `{score, percentile, level, rank, display_eligible, quality}` + 최상위 `fall` 과 같은 날짜·품질 정보. 예측이 없으면 `null`.
- `facilities` 는 종류별 셀 안 개수·인접 포함 개수·가장 가까운 거리(m).
- `nearest_drive_min` 은 실제 도로 기준(OSRM, 막힘 없는 상태, 도로가 300m 넘게 멀면 걷는 시간 추가). `drive_source` 가 `osrm` 이면 `nearest_road_m`(도로 거리)·`nearest_name`(가장 빨리 닿는 시설)이 있고, `straight` 면 직선×1.3÷40km/h 근사(추자도·한라산 고지대 등 도로로 닿지 않는 셀, CCTV·숙박).
- `weather.metrics` 는 판별에 쓴 지표 (3·12시간 누적 강수 등).

---

## ④ `GET /api/facilities?type={시설종류}` — 시설 마커

| `type` | 시설 | 개수 | 원천 |
|---|---|---|---|
| `fire_station` | 119안전센터 | 24 | 소방청 119안전센터 현황 |
| `cctv` | CCTV | 1,291 | 행정안전부 전국CCTV표준데이터 (2020년 기준 일부) |
| `convenience` | 편의점 | 1,300 | 소상공인시장진흥공단 상가정보 2026-06 |
| `lodging` | 숙박 | 1,153 | 소상공인시장진흥공단 상가정보 2026-06 |
| `police` | 지구대·파출소 | 25 | 경찰청 2025-12-31 (좌표 Nominatim) |
| `er` | 응급의료기관 | 6 | 제주특별자치도 2025-12-31 (좌표 Nominatim) |

```json
{
  "type": "FeatureCollection",
  "features": [
    { "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [126.9246, 33.471526] },
      "properties": { "id": 49, "ext_id": "cctv-1", "type": "cctv", "name": "서귀포서 성산읍 오조리 4-7", "address": null,
                      "h3": "8830d10f39fffff", "detail": { "purpose": "시설물관리", "cameras": 8 },
                      "source": "행정안전부 전국CCTV표준데이터(공공데이터포털, 2020년 기준 일부)" } }
  ]
}
```

---

## `GET /api/weather/live` — 선택한 제주 좌표의 현재 날씨

```bash
curl 'http://localhost:8080/api/weather/live?lat=33.4996&lng=126.5312'
```

`lat`은 위도(32.9~34.2), `lng`는 경도(125.9~127.2)입니다. 선택한 좌표를 기상청 약 5km 격자 `nx`, `ny`로 바꾸어 조회합니다. 서버에 [공공데이터포털 단기예보 조회서비스](https://www.data.go.kr/data/15084084/openapi.do)의 `KMA_SERVICE_KEY`를 설정합니다.

| 필드 | 의미 |
|---|---|
| `lat`, `lng`, `nx`, `ny` | 요청 좌표와 기상청 격자 번호 |
| `source` | `observation` = 초단기실황, `forecast` = 초단기예보 |
| `base_at`, `valid_at`, `fetched_at` | 기상청 자료의 기준 시각, 적용 시각, 서버 수집 시각. 한국 시각(`+09:00`) ISO 8601 |
| `temperature_c`, `humidity_pct`, `wind_speed_mps`, `wind_direction_deg` | 기온(°C), 습도(%), 풍속(m/s), 풍향(°). 풍향은 결측 시 `null` |
| `precipitation_1h_mm`, `precipitation_1h_text` | 1시간 강수량(mm). 무강수는 `0`. 예보가 범위로 주어지면 숫자는 `null`, 문구는 예를 들어 `1.0mm 미만` |
| `precipitation_type_code`, `cached` | 기상청 강수형태 코드(결측 시 `null`), 서버 조회 재사용 여부 |

매시 10분부터 그 시각의 정시 실황을 조회합니다. 주요 항목이 결측이면 직전 시간의 `:30`을 요청해 현재 정시의 예보를 고릅니다. 화면에 `source`와 `base_at`을 표시하고, 예보에는 `valid_at`도 함께 표시합니다. `/api/grid`의 날짜별 기상 가산과 이 API의 현재 날씨는 별도로 조회합니다.

오류 응답은 `{"error":"안내 메시지"}`입니다. `400`은 좌표 오류, `404`는 실황과 예보 모두 자료 없음, `502`는 기상청 응답 오류, `503`은 키 미설정 또는 조회 한도, `504`는 응답 시간 초과입니다.

## 에러 응답

| 상황 | 코드 | 응답 |
|---|---|---|
| 없는 셀 ID | 404 | `{"error":"격자에 없는 셀"}` |
| bbox 형식 오류 | 400 | `{"error":"bbox=minLng,minLat,maxLng,maxLat"}` |
| 시각 오류 | 400 | `{"error":"at 형식은 YYYY-MM-DDTHH:MM (KST)"}` |
| DB 오류 | 500 | `{"error":"…"}` |

---

## 표시 규칙 (ML 팀 인수인계서 요구사항 포함)

1. **색은 `risk_percentile`(0~100)** 로 칠한다.
2. 범례는 ①의 `legend`. **"사고 확률", "안전" 으로 표시하지 않는다.** percentile 90 = 도로 격자 중 상위 10% 라는 뜻.
3. `risk_percentile` 이 **null 인 셀은 "도로 자료 없음"** (회색 등). 0점·안전으로 칠하지 않는다.
4. 모델 점수는 날짜와 무관한 고정값이고, 시간에 따라 바뀌는 것은 **관측 기반 기상 가산뿐**이다. 예측이라고 쓰지 않는다.
5. 출처 표기: "교통사고 도로 모델(본섬 2026-09-14, 섬 수치지도 2025) + 기상청 AWS 관측 (호우 경보급 +0.15)"

백엔드 확인용 지도(`/`)의 색(참고): 90 이상 `#d73027` · 70~90 `#fc8d59` · 30~70 `#fee08b` · 10~30 `#ffeeb3` · 10 미만 `#fffbe5` · null `#bdbdbd`

---

## D3 연결 예시

```js
const API = 'https://{백엔드 도메인}';
const meta = await d3.json(`${API}/api/risk/meta`);           // 범례 제목 meta.legend, 등급 meta.levels

let at = null;                                                   // null = 지금
const q = () => `weather=on${at ? `&at=${at}` : ''}`;
const grid = await d3.json(`${API}/api/grid?${q()}`);
const projection = d3.geoMercator().fitSize([width, height], grid);
const NO_DATA = '#bdbdbd';
const pct = d => d.properties.risk_percentile;

const cells = svg.selectAll('path.cell')
  .data(grid.features, d => d.properties.h3)
  .join('path').attr('class', 'cell').attr('d', d3.geoPath(projection));

function paint() {
  cells.attr('fill', d => pct(d) == null ? NO_DATA : color(pct(d)))
       .attr('fill-opacity', d => pct(d) == null ? 0.35 : 0.8);
}
paint();

// 시각 변경: 다시 받아 색만 갱신 (도형은 같음)
async function changeTime(newAt) {
  at = newAt;
  const g = await d3.json(`${API}/api/grid?${q()}`);
  const byH3 = new Map(g.features.map(f => [f.properties.h3, f.properties]));
  cells.each(d => { d.properties = byH3.get(d.properties.h3); });
  paint();
}

// 셀 클릭
cells.on('click', async (event, d) => {
  const cell = await d3.json(`${API}/api/cells/${d.properties.h3}?${q()}`);
  if (!cell.risk) { /* "도로 자료 없음 (안전하다는 뜻 아님)" */ return; }
  // `상위 ${(100 - cell.risk.percentile).toFixed(1)}%`, 등급 cell.risk.level
  // 기상: cell.risk.weather_bonus > 0 이면 `호우 경보급 +0.15 (가산 전 상위 ${(100 - cell.risk.base_percentile).toFixed(1)}%)`
});

// 시설 마커
const cctv = await d3.json(`${API}/api/facilities?type=cctv`);
```

---

## 자주 막히는 곳

| 증상 | 원인 / 해결 |
|---|---|
| `CORS policy` / `Failed to fetch` | 백엔드가 꺼져 있음, 주소 오타, 또는 운영 `CORS_ORIGINS` 에 프론트 주소가 없음 |
| 화면이 통째로 한 색으로 덮임 | 폴리곤 방향 문제. 백엔드가 CW 로 주므로 프론트에서 뒤집지 말 것 |
| 아무것도 안 보이거나 점 하나에 몰림 | `fitSize(…, grid)` 안 함, 또는 좌표를 [위도, 경도] 로 착각 |
| 일부 셀이 `NaN` 색 | `risk_percentile` 이 null 인 셀. "도로 자료 없음" 으로 따로 칠할 것 |
| 기상 가산이 안 보임 | 그 시각에 호우 경보급 지점이 없거나(`weather_bonus` 0), `weather.status` 가 `no_data` |

## 참고 (프론트에서 안 써도 되는 것)

- `GET /api/health` — 서버·DB 상태 확인 (`{"status":"ok"}`)
- `dummy_*`, `ems_count`, `congestion`, `dummy`, `ems` — 백엔드 테스트용 값
