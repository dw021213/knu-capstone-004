// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { createApiSource } from './api';
afterEach(() => vi.unstubAllGlobals());
const properties = {
  h3: '8830d02011fffff',
  road_source: null,
  risk_percentile: 99,
  p_combined_gh_safety: 89.2,
  p_combined_gh_level: 2,
  p_scope: 'fall_only_partial',
  p_traffic_gh_level: null,
  p_fall_gh_level: 4,
  p_gh_minutes: 54.4,
};
function respond(p: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (url: string) =>
        new Response(
          JSON.stringify(
            url.includes('/api/grid')
              ? {
                  weather: { status: 'ok' },
                  v4: {
                    status: 'ok',
                    prediction_date: '2026-11-04',
                    requested_date: '2026-12-06',
                    stale: true,
                    data_quality: 'partial_arrivals',
                  },
                  features: [{ properties: p }],
                }
              : { datasetId: 'legacy' },
          ),
          { headers: { 'Content-Type': 'application/json' } },
        ),
    ),
  );
}
it('uses final safety and server grade, ignoring conflicting legacy risk', async () => {
  respond(properties);
  const scores = await createApiSource('http://api').getScores();
  expect(scores.cells.get(properties.h3)).toMatchObject({
    safetyScore: 89.2,
    level: 2,
    partial: true,
    status: 'ok',
    trafficLevel: null,
    fallLevel: 4,
    emergencyMinutes: 54.4,
  });
  expect(scores.prediction).toMatchObject({
    date: '2026-11-04',
    stale: true,
    quality: 'partial_arrivals',
  });
});
it('missing final output stays unavailable instead of falling back to old traffic score', async () => {
  respond({ ...properties, p_combined_gh_safety: null, p_combined_gh_level: null });
  expect((await createApiSource('http://api').getScores()).cells.get(properties.h3)).toMatchObject({
    safetyScore: null,
    level: null,
    status: 'no_data',
  });
});
it('rejects invalid final scores and grades', async () => {
  respond({ ...properties, p_combined_gh_safety: 120, p_combined_gh_level: 8 });
  expect((await createApiSource('http://api').getScores()).cells.get(properties.h3)).toMatchObject({
    safetyScore: null,
    level: null,
    status: 'no_data',
  });
});
