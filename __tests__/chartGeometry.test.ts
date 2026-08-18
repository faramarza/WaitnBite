import { buildChartModel, buildPaths, makeScales } from '../src/components/chartGeometry';
import type { TrendPoint } from '../src/domain/weightTrend';

/**
 * These exist because of a crash the type checker and the test suite both
 * missed: the projection path was guarded on the projection being non-empty,
 * then dereferenced the last *history* point. A chart with a forecast and no
 * weigh-ins died on `undefined.x`.
 */

const OPTIONS = {
  width: 320,
  height: 190,
  padding: { top: 14, right: 10, bottom: 22, left: 10 },
};

function trend(dayKey: string, trendLb: number, actualLb: number | null = null): TrendPoint {
  return { dayKey, trendLb, actualLb };
}

function hasFiniteCoords(path: string): boolean {
  return path === '' || !/NaN|Infinity|undefined/.test(path);
}

describe('chart model', () => {
  it('builds from history alone', () => {
    const model = buildChartModel(
      [trend('2026-08-01', 240, 240), trend('2026-08-02', 239.5)],
      undefined,
      210,
    );
    expect(model).not.toBeNull();
    expect(model!.historyPoints).toHaveLength(2);
    expect(model!.projectionPoints).toHaveLength(0);
  });

  it('returns null when there is nothing to plot', () => {
    // A goal line on its own is not a chart.
    expect(buildChartModel([], undefined, 210)).toBeNull();
    expect(buildChartModel([], [], 210)).toBeNull();
  });

  it('continues the projection from the end of history', () => {
    const model = buildChartModel(
      [trend('2026-08-01', 240), trend('2026-08-02', 239)],
      [
        { dayKey: '2026-08-03', weightLb: 238 },
        { dayKey: '2026-08-04', weightLb: 237 },
      ],
      210,
    );
    // History occupies x = 0,1 — the projection joins at 1, not at 2.
    expect(model!.projectionPoints.map((p) => p.x)).toEqual([1, 2]);
  });

  it('starts the projection at zero when there is no history to join', () => {
    const model = buildChartModel([], [{ dayKey: '2026-08-03', weightLb: 238 }], 210);
    expect(model!.projectionPoints[0].x).toBe(0);
  });

  it('pads the y-range so a small fluctuation is not a cliff', () => {
    const model = buildChartModel(
      [trend('2026-08-01', 240), trend('2026-08-02', 239.8)],
      undefined,
      239,
    );
    expect(model!.max - model!.min).toBeGreaterThanOrEqual(4);
  });

  it('ignores non-finite values rather than poisoning the range', () => {
    const model = buildChartModel([trend('2026-08-01', Number.NaN)], undefined, 210);
    expect(model).not.toBeNull();
    expect(Number.isFinite(model!.min)).toBe(true);
    expect(Number.isFinite(model!.max)).toBe(true);
  });
});

describe('chart paths', () => {
  it('draws a projection with no history without crashing', () => {
    // The exact case that crashed: forecast present, zero weigh-ins.
    const model = buildChartModel(
      [],
      [
        { dayKey: '2026-08-03', weightLb: 238 },
        { dayKey: '2026-08-04', weightLb: 237 },
      ],
      210,
    );
    expect(model).not.toBeNull();

    const paths = buildPaths(model!, OPTIONS);
    expect(paths.historyPath).toBe('');
    expect(paths.projectionPath).not.toBe('');
    expect(hasFiniteCoords(paths.projectionPath)).toBe(true);
    // No history means no area to fill under it.
    expect(paths.areaPath).toBe('');
  });

  it('joins the projection onto the end of the history line', () => {
    const model = buildChartModel(
      [trend('2026-08-01', 240), trend('2026-08-02', 239)],
      [{ dayKey: '2026-08-03', weightLb: 238 }],
      210,
    );
    const paths = buildPaths(model!, OPTIONS);
    // One move plus history-tail + projection points.
    expect(paths.projectionPath.startsWith('M')).toBe(true);
    expect(paths.projectionPath.split('L')).toHaveLength(2);
  });

  it('draws a single projection point without a dangling path', () => {
    const model = buildChartModel([], [{ dayKey: '2026-08-03', weightLb: 238 }], 210);
    const paths = buildPaths(model!, OPTIONS);
    expect(hasFiniteCoords(paths.projectionPath)).toBe(true);
  });

  it('produces finite coordinates for a single history point', () => {
    const model = buildChartModel([trend('2026-08-01', 240, 240)], undefined, 210);
    const paths = buildPaths(model!, OPTIONS);
    expect(hasFiniteCoords(paths.historyPath)).toBe(true);
    expect(paths.areaPath).toBe('');
  });

  it('never divides by a zero span', () => {
    // Every value identical — the padding should keep the scale usable.
    const model = buildChartModel(
      [trend('2026-08-01', 200), trend('2026-08-02', 200)],
      undefined,
      200,
    );
    const { yScale } = makeScales(model!, OPTIONS);
    expect(Number.isFinite(yScale(200))).toBe(true);
  });

  it('keeps every plotted point inside the canvas', () => {
    const model = buildChartModel(
      [trend('2026-08-01', 240, 244), trend('2026-08-02', 239)],
      [{ dayKey: '2026-08-03', weightLb: 210 }],
      210,
    );
    const { xScale, yScale } = makeScales(model!, OPTIONS);

    for (const point of [...model!.historyPoints, ...model!.projectionPoints]) {
      expect(xScale(point.x)).toBeGreaterThanOrEqual(OPTIONS.padding.left - 0.01);
      expect(xScale(point.x)).toBeLessThanOrEqual(OPTIONS.width - OPTIONS.padding.right + 0.01);
      expect(yScale(point.trend)).toBeGreaterThanOrEqual(OPTIONS.padding.top - 0.01);
      expect(yScale(point.trend)).toBeLessThanOrEqual(
        OPTIONS.height - OPTIONS.padding.bottom + 0.01,
      );
    }
  });

  it('reports the first and last days for the axis labels', () => {
    const model = buildChartModel(
      [trend('2026-08-01', 240)],
      [{ dayKey: '2026-12-25', weightLb: 210 }],
      210,
    );
    expect(model!.firstDay).toBe('2026-08-01');
    expect(model!.lastDay).toBe('2026-12-25');
  });
});
