import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { FinalSafety } from './FinalSafety';
it('shows final safety direction, missing traffic and emergency estimate', () => {
  render(
    <FinalSafety
      cell={{
        h3: 'x',
        percentile: 10.8,
        level: 2,
        roadSource: 'none',
        status: 'ok',
        safetyScore: 89.2,
        partial: true,
        trafficLevel: null,
        fallLevel: 4,
        emergencyMinutes: 54.4,
      }}
    />,
  );
  expect(screen.getByText(/89.2/)).toBeInTheDocument();
  expect(screen.getByText(/높을수록 안전/)).toBeInTheDocument();
  expect(screen.getByText(/넘어짐·추락만/)).toBeInTheDocument();
  expect(screen.getByText(/54.4분/)).toBeInTheDocument();
});
