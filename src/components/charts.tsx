/**
 * Schlanke SVG-Charts (react-native-svg) – bewusst ohne Chart-Kit,
 * damit Design & Performance der App folgen. Balken + Linienglättung simpel.
 */
import React from "react";
import Svg, {
  Rect,
  Path,
  Line,
  Text as SvgText,
  Circle,
} from "react-native-svg";
import { colors } from "../theme";

export interface BarPoint {
  label: string;
  value: number;
}

export function BarChart({
  data,
  height = 140,
  color = colors.accent,
  maxOverride,
}: {
  data: BarPoint[];
  height?: number;
  color?: string;
  maxOverride?: number;
}) {
  const width = 320;
  const pad = { l: 30, r: 6, t: 10, b: 18 };
  const max = maxOverride ?? Math.max(1, ...data.map((d) => d.value));
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const bw = data.length ? innerW / data.length : 0;

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      {[0, 0.5, 1].map((f) => (
        <Line
          key={f}
          x1={pad.l}
          x2={width - pad.r}
          y1={pad.t + innerH * (1 - f)}
          y2={pad.t + innerH * (1 - f)}
          stroke={colors.border}
          strokeWidth={1}
        />
      ))}
      {data.map((d, i) => {
        const h = max ? (d.value / max) * innerH : 0;
        return (
          <React.Fragment key={i}>
            <Rect
              x={pad.l + i * bw + bw * 0.18}
              y={pad.t + innerH - h}
              width={bw * 0.64}
              height={h}
              rx={3}
              fill={color}
              opacity={0.9}
            />
            <SvgText
              x={pad.l + i * bw + bw / 2}
              y={height - 4}
              fill={colors.textFaint}
              fontSize={9}
              textAnchor="middle"
            >
              {d.label}
            </SvgText>
          </React.Fragment>
        );
      })}
      <SvgText x={2} y={pad.t + 8} fill={colors.textFaint} fontSize={9}>
        {Math.round(max)}
      </SvgText>
      <SvgText x={2} y={pad.t + innerH} fill={colors.textFaint} fontSize={9}>
        0
      </SvgText>
    </Svg>
  );
}

export function LineChart({
  points,
  height = 140,
  color = colors.accent,
}: {
  points: { x: string; y: number }[];
  height?: number;
  color?: string;
}) {
  const width = 320;
  const pad = { l: 34, r: 8, t: 12, b: 18 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  if (points.length === 0) return null;
  const ys = points.map((p) => p.y);
  const minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const span = maxY - minY || 1;
  const px = (i: number) =>
    pad.l +
    (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const py = (y: number) => pad.t + innerH - ((y - minY) / span) * innerH;

  const d = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${px(i)},${py(p.y)}`)
    .join(" ");
  const area = `${d} L${px(points.length - 1)},${pad.t + innerH} L${px(0)},${pad.t + innerH} Z`;

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <Path d={area} fill={color} opacity={0.12} />
      <Path
        d={d}
        stroke={color}
        strokeWidth={2.5}
        fill="none"
        strokeLinecap="round"
      />
      {points.map((p, i) => (
        <Circle key={i} cx={px(i)} cy={py(p.y)} r={3} fill={color} />
      ))}
      <SvgText x={2} y={pad.t + 8} fill={colors.textFaint} fontSize={9}>
        {Math.round(maxY)}
      </SvgText>
      <SvgText x={2} y={pad.t + innerH} fill={colors.textFaint} fontSize={9}>
        {Math.round(minY)}
      </SvgText>
    </Svg>
  );
}
