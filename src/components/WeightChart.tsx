import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { formatShortDate, type DayKey } from '../domain/date';
import { toDisplayWeight, type WeightUnit } from '../domain/units';
import type { TrendPoint } from '../domain/weightTrend';
import { useTheme } from '../theme';
import { buildChartModel, buildPaths, makeScales } from './chartGeometry';
import { AppText, Row } from './ui';

/**
 * Weight trend chart.
 *
 * Shows the smoothed trend line as the primary signal, raw weigh-ins as faint dots,
 * and the projection as a dashed continuation. Deliberately understated: the
 * y-axis is padded so a two-pound water swing doesn't look like a cliff.
 *
 * All the index arithmetic lives in `chartGeometry` where it can be tested.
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

  const model = useMemo(
    () => buildChartModel(history, projection, goalWeightLb),
    [history, projection, goalWeightLb],
  );

  if (!model || width === 0) {
    return <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} />;
  }

  const options = { width, height, padding };
  const { historyPath, projectionPath, areaPath } = buildPaths(model, options);
  const { xScale, yScale } = makeScales(model, options);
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

        {historyPath ? (
          <Path
            d={historyPath}
            stroke={theme.colors.accent}
            strokeWidth={2.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : null}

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
          {model.firstDay ? formatShortDate(model.firstDay) : ''}
        </AppText>
        <AppText variant="caption" tone="tertiary">
          Goal {toDisplayWeight(goalWeightLb, unit).toFixed(0)} {unit}
        </AppText>
        <AppText variant="caption" tone="tertiary">
          {model.lastDay ? formatShortDate(model.lastDay) : ''}
        </AppText>
      </Row>
    </View>
  );
}
