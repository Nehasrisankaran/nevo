import React, { useState, useEffect, useRef } from 'react';
import { ResponsiveContainer, AreaChart, Area, Tooltip } from 'recharts';
import { TrendingUp, TrendingDown, Minus, X, ChevronRight } from 'lucide-react';
import { cn } from '../../utils';

// ── Types ─────────────────────────────────────────────────────────────────────
export interface SparklinePoint {
  label: string;
  value: number;
}

export interface DrillDownItem {
  title: string;
  sub?: string;
  badge?: string;
  badgeColor?: string;
}

export interface SparklineKPICardProps {
  label: string;
  value: number;
  unit?: string;
  sub?: string;
  icon: React.ReactNode;
  color: string;
  accentColor?: string;
  sparkline?: SparklinePoint[];
  drillDown?: DrillDownItem[];
  drillDownTitle?: string;
  className?: string;
}

// ── Animated Number Counter ────────────────────────────────────────────────────
function AnimatedValue({ value, unit = '' }: { value: number; unit?: string }) {
  const [display, setDisplay] = useState(0);
  const prev = useRef(0);

  useEffect(() => {
    const target = value || 0;
    const from = prev.current;
    prev.current = target;
    if (from === target) { setDisplay(target); return; }
    const duration = 900;
    const fps = 16;
    const frames = Math.round(duration / fps);
    let frame = 0;
    const id = setInterval(() => {
      frame++;
      const t = frame / frames;
      const ease = 1 - Math.pow(1 - t, 4);
      setDisplay(Math.round(from + (target - from) * ease));
      if (frame >= frames) { setDisplay(target); clearInterval(id); }
    }, fps);
    return () => clearInterval(id);
  }, [value]);

  return <span className="tabular-nums">{display.toLocaleString()}{unit}</span>;
}

// ── Trend Badge ────────────────────────────────────────────────────────────────
function TrendBadge({ text }: { text?: string }) {
  if (!text) return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full">
      <Minus size={10} /> Active
    </span>
  );
  const isUp = /up|\+|increas|improv/i.test(text);
  const isDown = /down|decreas|reduc|drop/i.test(text);
  if (isUp) return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full">
      <TrendingUp size={10} /> {text}
    </span>
  );
  if (isDown) return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-2.5 py-0.5 rounded-full">
      <TrendingDown size={10} /> {text}
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2.5 py-0.5 rounded-full">
      {text}
    </span>
  );
}

const SparkTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 text-white text-[10px] font-semibold px-2 py-1 rounded-lg shadow-xl">
      <div className="text-slate-400">{label}</div>
      <div>{payload[0].value?.toLocaleString()}</div>
    </div>
  );
};

// ── Drill Down Drawer ──────────────────────────────────────────────────────────
function DrillDownDrawer({ title, items, onClose }: { title: string; items: DrillDownItem[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] animate-in fade-in duration-200" onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-80 max-w-[90vw] z-50 bg-white dark:bg-[#0f172a] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors">
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {items.length === 0 ? (
            <div className="text-center text-slate-400 text-sm py-10">No items to show.</div>
          ) : items.map((item, i) => (
            <div key={i} className="group flex items-start gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-700/60 hover:border-blue-200 dark:hover:border-blue-700 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 transition-all duration-150">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{item.title}</div>
                {item.sub && <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{item.sub}</div>}
              </div>
              {item.badge && (
                <span className={cn('shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full mt-0.5', item.badgeColor || 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300')}>
                  {item.badge}
                </span>
              )}
              <ChevronRight size={14} className="shrink-0 text-slate-300 dark:text-slate-600 group-hover:text-blue-400 mt-0.5 transition-colors" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// ── Main Card ──────────────────────────────────────────────────────────────────
export function SparklineKPICard({
  label, value, unit = '', sub, icon, color,
  accentColor = '#3b82f6', sparkline, drillDown, drillDownTitle, className,
}: SparklineKPICardProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isClickable = !!drillDown;

  return (
    <>
      <div
        role={isClickable ? 'button' : undefined}
        tabIndex={isClickable ? 0 : undefined}
        onClick={() => isClickable && setDrawerOpen(true)}
        onKeyDown={e => isClickable && e.key === 'Enter' && setDrawerOpen(true)}
        className={cn(
          'bg-white dark:bg-[#131b2e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-5 flex flex-col justify-between shadow-xs transition-all duration-200 hover:-translate-y-0.5',
          isClickable && 'cursor-pointer hover:shadow-lg hover:border-blue-300 dark:hover:border-blue-700 group',
          className
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors leading-tight">
            {label}
          </span>
          <div className={cn('w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform', color)}>
            {icon}
          </div>
        </div>

        <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight my-2">
          <AnimatedValue value={value} unit={unit} />
        </div>

        {sparkline && sparkline.length > 1 && (
          <div className="h-10 w-full -mx-1 mb-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparkline} margin={{ top: 2, right: 4, bottom: 0, left: 4 }}>
                <defs>
                  <linearGradient id={`sg-${label.replace(/\s/g, '')}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={accentColor} stopOpacity={0.25} />
                    <stop offset="95%" stopColor={accentColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Tooltip content={<SparkTooltip />} />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={accentColor}
                  strokeWidth={1.8}
                  fill={`url(#sg-${label.replace(/\s/g, '')})`}
                  dot={false}
                  activeDot={{ r: 3, fill: accentColor, strokeWidth: 0 }}
                  isAnimationActive
                  animationDuration={900}
                  animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 mt-0.5">
          <TrendBadge text={sub} />
          {isClickable && (
            <span className="text-[10px] text-blue-500 dark:text-blue-400 font-semibold opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
              Details <ChevronRight size={10} />
            </span>
          )}
        </div>
      </div>

      {drawerOpen && drillDown && (
        <DrillDownDrawer
          title={drillDownTitle || label}
          items={drillDown}
          onClose={() => setDrawerOpen(false)}
        />
      )}
    </>
  );
}

export default SparklineKPICard;
