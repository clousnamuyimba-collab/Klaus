"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/**
 * Single-series charts in the categorical slot-1 blue, with thin marks,
 * recessive axes and a hover tooltip. Every chart has a table of the same
 * numbers next to it on the page, so nothing depends on color or hover alone.
 */
const SERIES = "var(--chart-1)";
const AXIS = { stroke: "var(--muted-foreground)", fontSize: 12, tickLine: false, axisLine: false } as const;
const GRID = { stroke: "var(--border)", strokeDasharray: "0", vertical: false } as const;

function ChartTooltip({ active, payload, label, format }: { active?: boolean; payload?: { value: number }[]; label?: string | number; format: (v: number, l?: string | number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-foreground">{format(payload[0]!.value, label)}</p>
    </div>
  );
}

export function EnrollmentsChart({ data }: { data: { date: string; count: number }[] }) {
  const fmtDate = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="h-56" role="img" aria-label="New enrollments per day over the last 30 days">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="date" tickFormatter={fmtDate} minTickGap={32} {...AXIS} />
          <YAxis allowDecimals={false} {...AXIS} />
          <Tooltip
            cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
            content={<ChartTooltip format={(v, l) => `${fmtDate(String(l))}: ${v} new ${v === 1 ? "learner" : "learners"}`} />}
          />
          <Area type="monotone" dataKey="count" stroke={SERIES} strokeWidth={2} fill={SERIES} fillOpacity={0.12} activeDot={{ r: 4 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DropOffChart({ data }: { data: { percent: number; viewers: number }[] }) {
  return (
    <div className="h-56" role="img" aria-label="Share of viewers still watching at each point of the video">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="percent" tickFormatter={(v) => `${v}%`} {...AXIS} />
          <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} {...AXIS} />
          <Tooltip
            cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
            content={<ChartTooltip format={(v, l) => `${v}% of viewers reached ${l}% of the video`} />}
          />
          <Line type="monotone" dataKey="viewers" stroke={SERIES} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "var(--background)" }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LessonCompletionChart({ data }: { data: { title: string; completionRate: number }[] }) {
  return (
    <div style={{ height: Math.max(160, data.length * 30 + 30) }} role="img" aria-label="Share of enrolled learners who completed each lesson">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap={4}>
          <CartesianGrid {...GRID} vertical horizontal={false} />
          <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} {...AXIS} />
          <YAxis type="category" dataKey="title" width={170} tickFormatter={(t: string) => (t.length > 24 ? t.slice(0, 23) + "…" : t)} {...AXIS} />
          <Tooltip cursor={{ fill: "var(--accent)" }} content={<ChartTooltip format={(v, l) => `${l}: ${v}% completed`} />} />
          <Bar dataKey="completionRate" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
