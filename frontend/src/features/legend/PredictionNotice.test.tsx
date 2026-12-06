import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { PredictionNotice } from './PredictionNotice';
afterEach(cleanup);
it('warns when the selected day falls back to an old prediction', () => {
  render(
    <PredictionNotice
      prediction={{ date: '2026-11-04', stale: true, quality: 'partial_arrivals' }}
    />,
  );
  expect(screen.getByRole('status')).toHaveTextContent('2026-11-04');
  expect(screen.getByRole('status')).toHaveTextContent('이전 예측');
  expect(screen.getByRole('status')).toHaveTextContent('일부 결측');
});
it('does not call fresh predictions stale', () => {
  render(<PredictionNotice prediction={{ date: '2026-12-06', stale: false }} />);
  expect(screen.getByRole('status')).toHaveTextContent('2026-12-06');
  expect(screen.getByRole('status')).not.toHaveTextContent('이전 예측');
});
