package api

import (
	"os"
	"strings"
)

// riskPercentileSource 는 /api/grid 의 risk_percentile·risk_level·hazard_* 에 넣을 값.
// "v4"(기본): v4 종합 위험(기상·골든아워 반영)의 전체 기간 백분위를 예전 눈금으로 편 값 → 예전 등급 경계(10·30·70·90)로 나눠도 행안부 등급과 같다.
// "legacy": 2026-11 이전 교통 모델 백분위 + 기상 가산. 예전 값은 어느 쪽이든 risk_percentile_legacy 에 있다.
func riskPercentileSource() string {
	if strings.EqualFold(strings.TrimSpace(os.Getenv("RISK_PERCENTILE_SOURCE")), "legacy") {
		return "legacy"
	}
	return "v4"
}

// serverAPIKey prefers the environment and also supports the team's local key file.
func serverAPIKey(name string) string {
	if key := strings.TrimSpace(os.Getenv(name)); key != "" {
		return key
	}
	for _, path := range []string{".env.local", "../.env.local"} {
		raw, err := os.ReadFile(path)
		if err != nil {
			continue
		}
		var key string
		for _, line := range strings.Split(string(raw), "\n") {
			variable, value, ok := strings.Cut(strings.TrimSpace(line), "=")
			if ok && variable == name {
				key = strings.Trim(value, "\"' ")
			}
		}
		if key != "" {
			return key
		}
	}
	return ""
}
