import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { formatShortDate, type DayKey } from '../domain/date';
import { toDisplayWeight, type WeightUnit } from '../domain/units';
import type { TrendPoint } from '../domain/weightTrend';
import { useTheme } from '../theme';
import { AppText, Row } from './ui';

/**
 * Weight trend chart.
 *
 * Shows the smoothed trend line as the primary signal, raw weigh-ins as faint dots,
 * and the projection as a dashed continuation. Deliberately understated: the
 * y-axis is padded so a two-pound water swing doesn't look like a cliff.
 */
export function WeightChart({
  history,
  projection,
  goalWeightLb,
  unit,
  height = 190,
}: {
  history: TrendPoint[];
  projection?: { dayKey: DayKey; weightLb: number }[];
  goalWeightLb: number;
  unit: WeightUnit;
  height?: number;
}) {
  const theme = useTheme();
  const [width, setWidth] = React.useState(0);

  const padding = { top: 14, right: 10, bottom: 22, left: 10 };

  const model = useMemo(() => {
    const historyPoints = history.map((p, index) => ({
      x: index,
      trend: p.trendLb,
      actual: p.actualLb,
    }));

    const projectionPoints = (projection ?? []).map((p, index) => ({
      x: history.length - 1 + index,
      trend: p.weightLb,
    }));

    const values: number[] = [
      ...historyPoints.map((p) => p.trend),
      ...historyPoints.map((p) => p.actual).filter((v): v is number => v !== null),
      ...projectionPoints.map((p) => p.trend),
      goalWeightLb,
    ];

    if (values.length === 0) return null;

    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    // Pad the range so small fluctuations stay visually small.
    const pad = Math.max(2, (rawMax - rawMin) * 0.18);
    const min = rawMin - pad;
    const max = rawMax + pad;
    const lastX = Math.max(
      1,
      projectionPoints.length ? projectionPoints[projectionPoints.length - 1].x : historyPoints.length - 1,
    );

    return { historyPoints, projectionPoints, min, max, lastX };
  }, [history, projection, goalWeightLb]);

  if (!model || width === 0) {
    return <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} />;
  }

  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const xScale = (x: number) => padding.left + (x / model.lastX) * plotWidth;
  const yScale = (value: number) =>
    padding.top + (1 - (value - model.min) / (model.max - model.min)) * plotHeight;

  const toPath = (points: { x: number; trend: number }[]) =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xScale(p.x).toFixed(1)},${yScale(p.trend).toFixed(1)}`).join(' ');

  const historyPath = toPath(model.historyPoints);
  const projectionPath =
    model.projectionPoints.length > 1
      ? toPath([
          { x: model.historyPoints[model.historyPoints.length - 1].x, trend: model.historyPoints[model.historyPoints.length - 1].trend },
          ...model.projectionPoints,
        ])
      : '';

  const areaPath =
    model.historyPoints.length > 1
      ? `${historyPath} L${xScale(model.historyPoints[model.historyPoints.length - 1].x).toFixed(1)},${(
          padding.top + plotHeight
        ).toFixed(1)} L${xScale(0).toFixed(1)},${(padding.top + plotHeight).toFixed(1)} Z`
      : '';

  const goalY = yScale(goalWeightLb);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={theme.colors.accent} stopOpacity="0.18" />
            <Stop offset="1" stopColor={theme.colors.accent} stopOpacity="0" />
          </LinearGradient>
        </Defs>

        {/* Goal line */}
        <Line
          x1={padding.left}
          y1={goalY}
          x2={width - padding.right}
          y2={goalY}
          stroke={theme.colors.good}
          strokeWidth={1.5}
          strokeDasharray="5 5"
          opacity={0.8}
        />

        {areaPath ? <Path d={areaPath} fill="url(#trendFill)" /> : null}

        {projectionPath ? (
          <Path
            d={projectionPath}
            stroke={theme.colors.accent}
            strokeWidth={2}
            strokeDasharray="4 5"
            fill="none"
            opacity={0.7}
          />
        ) : null}

        <Path
          d={historyPath}
          stroke={theme.colors.accent}
          strokeWidth={2.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {model.historyPoints
          .filter((p) => p.actual !== null)
          .map((p) => (
            <Circle
              key={`dot-${p.x}`}
              cx={xScale(p.x)}
              cy={yScale(p.actual as number)}
              r={2.5}
              fill={theme.colors.plotSoft}
              stroke={theme.colors.accent}
              strokeWidth={1}
            />
          ))}
      </Svg>

      <Row style={{ justifyContent: 'space-between', marginTop: -6 }}>
        <AppText variant="caption" tone="tertiary">
          {history.length ? formatShortDate(history[0].dayKey) : ''}
        </AppText>
        <AppText variant="caption" tone="tertiary">
          Goal {toDisplayWeight(goalWeightLb, unit).toFixed(0)} {unit}
        </AppText>
        <AppText variant="caption" tone="tertiary">
          {projection?.length
            ? formatShortDate(projection[projection.length - 1].dayKey)
            : history.length
              ? formatShortDate(history[history.length - 1].dayKey)
              : ''}
        </AppText>
      </Row>
    </View>
  );
}
