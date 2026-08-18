import type { DayKey } from '../domain/date';
import type { TrendPoint } from '../domain/weightTrend';

/**
 * Weight-chart geometry.
 *
 * Pulled out of the component so it can be tested directly. The bug that
 * prompted this: the projection path was guarded on the *projection* being
 * non-empty, then dereferenced the last *history* point — so a chart with a
 * forecast but no weigh-ins crashed on `undefined.x`. Rendering code full of
 * index arithmetic needs tests, and tests need it out of the JSX.
 */

export interface ChartPoint {
  x: number;
  trend: number;
  actual: number | null;
}

export interface ChartModel {
  historyPoints: ChartPoint[];
  projectionPoints: { x: number; trend: number }[];
  min: number;
  max: number;
  lastX: number;
  firstDay: DayKey | null;
  lastDay: DayKey | null;
}

export interface ChartPaths {
  historyPath: string;
  projectionPath: string;
  areaPath: string;
}

export function buildChartModel(
  history: TrendPoint[],
  projection: { dayKey: DayKey; weightLb: number }[] | undefined,
  goalWeightLb: number,
): ChartModel | null {
  const historyPoints: ChartPoint[] = history.map((p, index) => ({
    x: index,
    trend: p.trendLb,
    actual: p.actualLb,
  }));

  // The projection continues from where history ends. With no history it starts
  // at zero rather than at -1, which would put the first point off-canvas.
  const projectionStart = Math.max(0, history.length - 1);
  const projectionPoints = (projection ?? []).map((p, index) => ({
    x: projectionStart + index,
    trend: p.weightLb,
  }));

  // Nothing to plot at all — the goal line alone isn't a chart.
  if (historyPoints.length === 0 && projectionPoints.length === 0) return null;

  const values = [
    ...historyPoints.map((p) => p.trend),
    ...historyPoints.map((p) => p.actual).filter((v): v is number => v !== null),
    ...projectionPoints.map((p) => p.trend),
    goalWeightLb,
  ].filter((v) => Number.isFinite(v));

  if (values.length === 0) return null;

  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  // Pad the range so small fluctuations stay visually small.
  const pad = Math.max(2, (rawMax - rawMin) * 0.18);

  const lastX = Math.max(
    1,
    projectionPoints.length
      ? projectionPoints[projectionPoints.length - 1].x
      : historyPoints.length - 1,
  );

  return {
    historyPoints,
    projectionPoints,
    min: rawMin - pad,
    max: rawMax + pad,
    lastX,
    firstDay: history[0]?.dayKey ?? projection?.[0]?.dayKey ?? null,
    lastDay:
      projection?.[projection.length - 1]?.dayKey ?? history[history.length - 1]?.dayKey ?? null,
  };
}

export interface ScaleOptions {
  width: number;
  height: number;
  padding: { top: number; right: number; bottom: number; left: number };
}

export function buildPaths(model: ChartModel, options: ScaleOptions): ChartPaths {
  const plotWidth = options.width - options.padding.left - options.padding.right;
  const plotHeight = options.height - options.padding.top - options.padding.bottom;

  const xScale = (x: number) => options.padding.left + (x / model.lastX) * plotWidth;
  const span = model.max - model.min;
  const yScale = (value: number) =>
    // A zero span would divide by zero; `buildChartModel` pads by at least 2 so
    // this can't happen, but the guard costs nothing and NaN coordinates are
    // invisible rather than loud.
    options.padding.top + (1 - (span === 0 ? 0.5 : (value - model.min) / span)) * plotHeight;

  const toPath = (points: { x: number; trend: number }[]) =>
    points
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${xScale(p.x).toFixed(1)},${yScale(p.trend).toFixed(1)}`)
      .join(' ');

  const historyPath = toPath(model.historyPoints);
  const lastHistory = model.historyPoints[model.historyPoints.length - 1];

  // Join the dashed projection onto the end of the solid line — but only when
  // there *is* an end to join to.
  const projectionPath =
    model.projectionPoints.length > 0
      ? toPath(lastHistory ? [lastHistory, ...model.projectionPoints] : model.projectionPoints)
      : '';

  const areaPath =
    model.historyPoints.length > 1 && lastHistory
      ? `${historyPath} L${xScale(lastHistory.x).toFixed(1)},${(
          options.padding.top + plotHeight
        ).toFixed(1)} L${xScale(0).toFixed(1)},${(options.padding.top + plotHeight).toFixed(1)} Z`
      : '';

  return { historyPath, projectionPath, areaPath };
}

export function makeScales(model: ChartModel, options: ScaleOptions) {
  const plotWidth = options.width - options.padding.left - options.padding.right;
  const plotHeight = options.height - options.padding.top - options.padding.bottom;
  const span = model.max - model.min;

  return {
    xScale: (x: number) => options.padding.left + (x / model.lastX) * plotWidth,
    yScale: (value: number) =>
      options.padding.top + (1 - (span === 0 ? 0.5 : (value - model.min) / span)) * plotHeight,
  };
}
