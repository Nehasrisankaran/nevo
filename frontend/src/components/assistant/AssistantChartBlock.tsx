import { memo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

const DEFAULT_COLORS = [
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
];

interface ChartSeries {
  key: string;
  label?: string;
  color?: string;
}

interface ChartSpec {
  type: 'bar' | 'line' | 'area' | 'pie';
  title?: string;
  xKey?: string;
  series?: ChartSeries[];
  data: Record<string, unknown>[];
}

interface AssistantChartBlockProps {
  specJson: string;
  compact?: boolean;
}

function AssistantChartBlock({ specJson, compact = false }: AssistantChartBlockProps) {
  let spec: ChartSpec | null = null;
  try {
    const parsed = JSON.parse(specJson) as ChartSpec;
    if (parsed && Array.isArray(parsed.data) && parsed.data.length > 0) {
      spec = parsed;
    }
  } catch {
    spec = null;
  }

  if (!spec) {
    return (
      <pre className="text-xs overflow-x-auto p-3 rounded-xl bg-slate-900 text-slate-100">
        <code>{specJson}</code>
      </pre>
    );
  }

  const xKey = spec.xKey || 'name';
  const series: ChartSeries[] =
    spec.series && spec.series.length > 0
      ? spec.series
      : Object.keys(spec.data[0])
          .filter((k) => k !== xKey && typeof spec!.data[0][k] === 'number')
          .map((k, idx) => ({
            key: k,
            label: k,
            color: DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
          }));

  if (series.length === 0) {
    return null;
  }

  const chartHeight = compact ? 210 : 270;

  return (
    <div className="my-2 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-2xs not-prose">
      {spec.title && (
        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2.5">
          {spec.title}
        </div>
      )}

      <div style={{ width: '100%', height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          {spec.type === 'pie' ? (
            <PieChart>
              <Pie
                data={spec.data}
                dataKey={series[0].key}
                nameKey={xKey}
                cx="50%"
                cy="50%"
                outerRadius={compact ? 68 : 90}
                label={({ name, value }) => `${name}: ${value}`}
              >
                {spec.data.map((_, idx) => (
                  <Cell
                    key={idx}
                    fill={DEFAULT_COLORS[idx % DEFAULT_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
            </PieChart>
          ) : spec.type === 'line' ? (
            <LineChart data={spec.data} margin={{ top: 10, right: 24, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
              <XAxis dataKey={xKey} tick={{ fontSize: 11 }} padding={{ left: 16, right: 16 }} />
              <YAxis tick={{ fontSize: 11 }} width={40} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
              {series.map((s, idx) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label || s.key}
                  stroke={s.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length]}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              ))}
            </LineChart>
          ) : spec.type === 'area' ? (
            <AreaChart data={spec.data} margin={{ top: 10, right: 24, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
              <XAxis dataKey={xKey} tick={{ fontSize: 11 }} padding={{ left: 16, right: 16 }} />
              <YAxis tick={{ fontSize: 11 }} width={40} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
              {series.map((s, idx) => {
                const color = s.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
                return (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label || s.key}
                    stroke={color}
                    fill={color}
                    fillOpacity={0.2}
                  />
                );
              })}
            </AreaChart>
          ) : (
            <BarChart data={spec.data} margin={{ top: 10, right: 24, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
              <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={40} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
              {series.map((s, idx) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label || s.key}
                  fill={s.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length]}
                  radius={[4, 4, 0, 0]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default memo(AssistantChartBlock);
