/// <reference path="../../src/types/global.d.ts" />
import { cellToLatLng, latLngToCell } from 'h3-js';
import { test, expect } from './fixtures';
test.skip(process.env.V4_E2E !== '1', '별도 API 모드 빌드에서 실행');
for (const tag of ['', '@desktop '])
  test(`${tag}최종 모델 안전점수와 부분 모델, 이전 예측을 표시한다`, async ({ page }) => {
    const h3 = latLngToCell(33.4996, 126.5312, 8);
    await page.route('**/api/grid?**', (r) =>
      r.fulfill({
        json: {
          weather: { status: 'ok' },
          v4: {
            model_id: 'v4-contract',
            prediction_date: '2026-11-04',
            stale: true,
            data_quality: 'partial_arrivals',
          },
          features: [
            {
              properties: {
                h3,
                road_source: null,
                risk_percentile: 99,
                p_combined_gh_safety: 89.2,
                p_combined_gh_level: 2,
                p_fall_gh_level: 4,
                p_traffic_gh_level: null,
                p_scope: 'fall_only_partial',
                p_gh_minutes: 54.4,
              },
            },
          ],
        },
      }),
    );
    await page.route('**/api/facilities?**', (r) => r.fulfill({ json: { features: [] } }));
    await page.goto('/');
    await page.waitForFunction(() => window.__mapReady === true);
    await expect(page.getByRole('status').filter({ hasText: '예측 기준일' })).toContainText(
      '2026-11-04',
    );
    const [lat, lng] = cellToLatLng(h3);
    const [x, y] = await page.evaluate(([a, b]) => window.__mapDebug!.project(a, b), [lng, lat]);
    await page.mouse.click(x, y);
    const sheet = page.getByTestId('cell-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('sheet-badge')).toHaveText('2 · 안전');
    await expect(sheet).toContainText('안전점수 89.2');
    await expect(sheet).toContainText('넘어짐·추락만');
    await expect(sheet).toContainText('54.4분');
  });
