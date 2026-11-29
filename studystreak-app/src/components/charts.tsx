'use client';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMinutes } from '@/lib/domain/dates';

/* Charts follow the dataviz method: one hue per single series, no legend for one series,
   recessive grid, 4px rounded data-ends, hover tooltips, text in text inks. */

function TooltipBox({ active, payload, label, unit }: { active?: boolean; payload?: { value: number }[]; label?: string; unit: 'minutes' | 'count' }) {
  if (!active || !payload?.length) return null;
  const v = payload[0]!.value;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-card">
      <div className="text-muted">{label}</div>
      <div className="tabular mt-0.5 text-sm font-semibold text-fg">{unit === 'minutes' ? formatMinutes(v) : v}</div>
    </div>
  );
}

const axisTickMinutes = (v: number) => (v >= 60 ? (v % 60 === 0 ? `${v / 60}h` : `${(v / 60).toFixed(1)}h`) : `${v}m`);

export function MinutesBars({ data, height = 240, color = 'var(--chart-1)', xKey = 'label', yKey = 'minutes', unit = 'minutes', ariaLabel }: { data: Record<string, unknown>[]; height?: number; color?: string; xKey?: string; yKey?: string; unit?: 'minutes' | 'count'; ariaLabel: string }) {
  return (
    <div role="img" aria-label={ariaLabel} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -12, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} />
          <XAxis dataKey={xKey} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={12} />
          <YAxis tickLine={false} axisLine={false} width={44} allowDecimals={false} tickFormatter={unit === 'minutes' ? axisTickMinutes : undefined} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<TooltipBox unit={unit} />} />
          <Bar dataKey={yKey} fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendLine({ data, height = 220, ariaLabel }: { data: { label: string; value: number }[]; height?: number; ariaLabel: string }) {
  return (
    <div role="img" aria-label={ariaLabel} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} />
          <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={axisTickMinutes} />
          <Tooltip cursor={{ stroke: 'var(--border-strong)' }} content={<TooltipBox unit="minutes" />} />
          <Line type="monotone" dataKey="value" stroke="var(--chart-1)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)' }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Ranked horizontal bars with direct labels: identity is never colour-alone. */
export function RankedBars({ rows }: { rows: { id: string; name: string; color: string; minutes: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.minutes));
  const total = rows.reduce((s, r) => s + r.minutes, 0);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.id}>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden />
              <span className="truncate font-medium">{r.name}</span>
            </span>
            <span className="tabular shrink-0 text-muted">
              {formatMinutes(r.minutes)} · {total ? Math.round((r.minutes / total) * 100) : 0}%
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full" style={{ width: `${(r.minutes / max) * 100}%`, background: r.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
