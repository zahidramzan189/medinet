"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const SERIES = ["#0E8A5F", "#0EA5E9", "#5BD6A4", "#F59E0B", "#6366F1", "#EF4444"];
const axis = { tick: { fill: "#0E1A2B88", fontSize: 12 }, axisLine: false, tickLine: false } as const;
const tip = { contentStyle: { borderRadius: 12, border: "1px solid #0A1A3F14", boxShadow: "0 8px 24px -8px rgba(10,26,63,.2)" } };

type S = { key: string; label: string; color?: string };

export function TrendChart({ data, x, series, height = 280, area = true }: { data: Record<string, unknown>[]; x: string; series: S[]; height?: number; area?: boolean }) {
  const Chart = area ? AreaChart : LineChart;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <Chart data={data} margin={{ left: -10, right: 8, top: 8 }}>
        <defs>{series.map((s, i) => (
          <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color || SERIES[i]} stopOpacity={0.35} /><stop offset="1" stopColor={s.color || SERIES[i]} stopOpacity={0} /></linearGradient>
        ))}</defs>
        <CartesianGrid stroke="#0A1A3F0D" vertical={false} />
        <XAxis dataKey={x} {...axis} minTickGap={24} />
        <YAxis {...axis} allowDecimals={false} />
        <Tooltip {...tip} />
        {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => area
          ? <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color || SERIES[i]} strokeWidth={2.5} fill={`url(#g-${s.key})`} />
          : <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color || SERIES[i]} strokeWidth={2.5} dot={false} strokeDasharray={s.key.includes("bound") ? "4 4" : undefined} />)}
      </Chart>
    </ResponsiveContainer>
  );
}

export function BarsChart({ data, x, series, height = 280, horizontal }: { data: Record<string, unknown>[]; x: string; series: S[]; height?: number; horizontal?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ left: horizontal ? 40 : -10, right: 8, top: 8 }}>
        <CartesianGrid stroke="#0A1A3F0D" vertical={!!horizontal} horizontal={!horizontal} />
        {horizontal ? (<><XAxis type="number" {...axis} /><YAxis type="category" dataKey={x} {...axis} width={120} /></>) : (<><XAxis dataKey={x} {...axis} /><YAxis {...axis} /></>)}
        <Tooltip {...tip} cursor={{ fill: "#0E8A5F12" }} />
        {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color || SERIES[i]} radius={horizontal ? [0, 8, 8, 0] : [8, 8, 0, 0]} maxBarSize={36} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}
