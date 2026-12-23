import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal, Check, RotateCcw } from 'lucide-react';
import { projectManagerService } from '../../services/projectManagerService';
import { authApi } from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { PageHeader } from '../ui';
import {
  Chart as ChartJS,
  registerables
} from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';

// Register standard Chart.js components
ChartJS.register(...registerables);

// Exact color palette matching reference design
const COLORS: Record<string, string> = {
  completed: '#1d63ff',
  in_progress: '#ea580c',
  not_started: '#64748b',
  blocked: '#dc2626',
  in_review: '#f59e0b'
};

type ChartViewMode = '2d' | '3d' | 'area' | 'pie_pct';

interface AnalyticsViewConfig {
  defaultMode: ChartViewMode;
  enabledModes: Record<ChartViewMode, boolean>;
}

const VIEW_CONFIG_STORAGE_KEY = 'fanam_analytics_views';

const DEFAULT_VIEW_CONFIG: AnalyticsViewConfig = {
  defaultMode: '2d',
  enabledModes: {
    '2d': true,
    '3d': false,
    'area': false,
    'pie_pct': false,
  },
};

function normalizeViewConfig(raw: any): AnalyticsViewConfig {
  const enabled: Record<ChartViewMode, boolean> = {
    '2d': true,
    '3d': Boolean(raw?.enabledModes?.['3d']),
    'area': Boolean(raw?.enabledModes?.['area']),
    'pie_pct': Boolean(raw?.enabledModes?.['pie_pct']),
  };
  const candidateDefault = raw?.defaultMode as ChartViewMode | undefined;
  const defaultMode: ChartViewMode =
    candidateDefault && enabled[candidateDefault] ? candidateDefault : '2d';
  return { defaultMode, enabledModes: enabled };
}

function loadInitialViewConfig(userPrefs?: any): AnalyticsViewConfig {
  if (userPrefs?.analytics_views) {
    return normalizeViewConfig(userPrefs.analytics_views);
  }
  try {
    const saved = localStorage.getItem(VIEW_CONFIG_STORAGE_KEY);
    if (saved) return normalizeViewConfig(JSON.parse(saved));
  } catch {
    // Ignore storage parse failures
  }
  return DEFAULT_VIEW_CONFIG;
}

interface AreaSeriesInput {
  label: string;
  color: string;
  data: number[];
  pointRadius?: number;
}

/**
 * Order overlapping area curves by total area size so Chart.js draws the
 * largest curve first (backmost layer) and the smallest curve last (frontmost/topmost layer).
 * In Chart.js _drawDatasets(), metasets are sorted ascending by `order` and drawn in reverse index order.
 */
function buildOrderedAreaDatasets(series: AreaSeriesInput[]) {
  const ranked = series.map((item) => ({
    ...item,
    totalArea: item.data.reduce((sum, val) => sum + (Number(val) || 0), 0),
  }));
  ranked.sort((a, b) => a.totalArea - b.totalArea);

  return ranked.map((item, idx) => ({
    label: item.label,
    data: item.data,
    borderColor: item.color,
    backgroundColor: /^#[0-9a-fA-F]{6}$/.test(item.color) ? `${item.color}55` : item.color,
    fill: 'origin',
    tension: 0.35,
    pointRadius: item.pointRadius ?? 3,
    pointHoverRadius: 5,
    borderWidth: 2,
    order: idx + 1,
  }));
}

// 1. Isometric 3D Bar & Column Plugin
const isometric3DPlugin = {
  id: 'isometric3D',
  beforeDatasetsDraw(chart: any, _args: any, pluginOptions: any) {
    if (!pluginOptions || !pluginOptions.enabled) return;
    const ctx = chart.ctx;
    const depthX = pluginOptions.depthX || 12;
    const depthY = pluginOptions.depthY || 10;

    ctx.save();
    chart.data.datasets.forEach((dataset: any, datasetIndex: number) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) return;

      meta.data.forEach((element: any, dataIndex: number) => {
        const { x, y, width, height, base } = element;
        if (Math.abs(height) < 0.5 || y >= base) return;

        let baseColor = '#4f86ff';
        if (dataset.backgroundColor) {
          if (Array.isArray(dataset.backgroundColor)) {
            baseColor = dataset.backgroundColor[dataIndex % dataset.backgroundColor.length];
          } else {
            baseColor = dataset.backgroundColor;
          }
        }

        const colorMap: Record<string, { top: string; side: string }> = {
          '#0284c7': { top: '#38bdf8', side: '#0369a1' },
          '#1e3a8a': { top: '#3b82f6', side: '#172554' },
          '#1d63ff': { top: '#4f86ff', side: '#002699' },
          '#ea580c': { top: '#fb923c', side: '#9a3412' },
          '#64748b': { top: '#94a3b8', side: '#334155' },
          '#dc2626': { top: '#f87171', side: '#991b1b' },
          '#f59e0b': { top: '#fbbf24', side: '#b45309' },
          '#94a3b8': { top: '#cbd5e1', side: '#475569' },
          '#6366f1': { top: '#818cf8', side: '#4338ca' },
          '#10b981': { top: '#34d399', side: '#047857' }
        };

        const hexColor = (baseColor || '').substring(0, 7).toLowerCase();
        const topColor = colorMap[hexColor] ? colorMap[hexColor].top : '#ffffff';
        const sideColor = colorMap[hexColor] ? colorMap[hexColor].side : '#000000';

        // Right 3D Extrusion Facet
        ctx.fillStyle = sideColor;
        ctx.beginPath();
        ctx.moveTo(x + width / 2, y);
        ctx.lineTo(x + width / 2 + depthX, y - depthY);
        ctx.lineTo(x + width / 2 + depthX, base - depthY);
        ctx.lineTo(x + width / 2, base);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 0.5;
        ctx.stroke();

        // Top Diamond Face
        ctx.fillStyle = topColor;
        ctx.beginPath();
        ctx.moveTo(x - width / 2, y);
        ctx.lineTo(x - width / 2 + depthX, y - depthY);
        ctx.lineTo(x + width / 2 + depthX, y - depthY);
        ctx.lineTo(x + width / 2, y);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      });
    });
    ctx.restore();
  }
};

// 2. High-Clarity 3D Donut Plugin
const donut3DPlugin = {
  id: 'donut3D',
  beforeDatasetsDraw(chart: any, _args: any, pluginOptions: any) {
    if (!pluginOptions || !pluginOptions.enabled) return;
    const ctx = chart.ctx;
    const meta = chart.getDatasetMeta(0);
    if (!meta || !meta.data || meta.data.length === 0) return;

    const dataset = chart.data.datasets[0];
    const rawData = dataset.data as number[];
    const total = rawData.reduce((a, b) => (a || 0) + (b || 0), 0);
    if (total <= 0) return;

    const depth = pluginOptions.depth || 20;
    const scaleY = pluginOptions.scaleY || 0.58;
    const cutoutRate = pluginOptions.cutoutRate || 0.54;

    ctx.save();
    const center = meta.data[0];
    const cx = center.x;
    const cy = center.y;
    const rx = center.outerRadius;
    const ry = rx * scaleY;
    const innerRx = rx * cutoutRate;
    const innerRy = ry * cutoutRate;

    // Draw 3D Cylindrical Depth Skirt
    meta.data.forEach((element: any, index: number) => {
      const val = rawData[index];
      if (val <= 0) return;
      const { startAngle, endAngle } = element;
      const s = Math.max(0, Math.min(Math.PI, startAngle));
      const e = Math.max(0, Math.min(Math.PI, endAngle));
      if (e <= s) return;

      const sideColor = index === 0 ? '#002699' : (index === 1 ? '#9a3412' : (index === 2 ? '#334155' : '#991b1b'));

      for (let d = depth; d > 0; d -= 1) {
        ctx.beginPath();
        ctx.ellipse(cx, cy + d, rx, ry, 0, s, e);
        ctx.ellipse(cx, cy + d, innerRx, innerRy, 0, e, s, true);
        ctx.fillStyle = sideColor;
        ctx.fill();
      }
    });
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, scaleY);
    ctx.translate(-cx, -cy);
  },
  afterDatasetsDraw(chart: any, _args: any, pluginOptions: any) {
    if (!pluginOptions || !pluginOptions.enabled) return;
    const ctx = chart.ctx;
    ctx.restore();

    const meta = chart.getDatasetMeta(0);
    if (!meta || !meta.data || meta.data.length === 0) return;

    const dataset = chart.data.datasets[0];
    const rawData = dataset.data as number[];
    const total = rawData.reduce((a, b) => (a || 0) + (b || 0), 0);
    if (total <= 0) return;

    const scaleY = pluginOptions.scaleY || 0.58;
    const cutoutRate = pluginOptions.cutoutRate || 0.54;

    ctx.save();
    const center = meta.data[0];
    const cx = center.x;
    const cy = center.y;
    const rx = center.outerRadius;
    const ry = rx * scaleY;
    const innerRx = rx * cutoutRate;
    const innerRy = ry * cutoutRate;

    // Floating Center KPI Badge
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, innerRx * 0.88, innerRy * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 17px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(total), cx, cy - 8);

    ctx.fillStyle = '#64748b';
    ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('TOTAL TASKS', cx, cy + 9);
    ctx.restore();

    // Callout lines
    const targetShelves: Array<{ x: number; y: number; align: CanvasTextAlign }> = [
      { x: cx + rx + 30, y: cy + ry * 0.40, align: 'left' },
      { x: cx - rx - 35, y: cy + ry * 0.35, align: 'right' },
      { x: cx - rx - 35, y: cy - ry * 0.45, align: 'right' },
      { x: cx + rx + 30, y: cy - ry * 0.45, align: 'left' }
    ];

    meta.data.forEach((element: any, index: number) => {
      const val = rawData[index];
      if (val <= 0) return;
      const pct = Math.round((val / total) * 100);
      const { startAngle, endAngle } = element;
      const midAngle = (startAngle + endAngle) / 2;

      const edgeX = cx + Math.cos(midAngle) * rx;
      const edgeY = cy + Math.sin(midAngle) * ry;

      const shelf = targetShelves[index] || {
        x: cx + Math.cos(midAngle) * (rx + 28),
        y: cy + Math.sin(midAngle) * (ry + 20),
        align: (Math.cos(midAngle) >= 0 ? 'left' : 'right') as CanvasTextAlign
      };

      const color = dataset.backgroundColor[index] || '#4f46e5';
      const label = chart.data.labels[index] || '';

      ctx.beginPath();
      ctx.moveTo(edgeX, edgeY);
      const elbowX = shelf.align === 'left' ? shelf.x - 8 : shelf.x + 8;
      ctx.lineTo(elbowX, shelf.y);
      ctx.lineTo(shelf.x, shelf.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(edgeX, edgeY, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = shelf.align;
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(`${label}: ${val}`, shelf.x, shelf.y - 2);

      ctx.font = '800 11.5px "JetBrains Mono", monospace';
      ctx.textBaseline = 'top';
      ctx.fillStyle = color;
      ctx.fillText(`(${pct}%)`, shelf.x, shelf.y + 1);
    });

    ctx.restore();
  }
};

// 3. In-Slice Percentage Plugin for Classic Pie
const piePercentPlugin = {
  id: 'piePercent',
  afterDatasetsDraw(chart: any, _args: any, pluginOptions: any) {
    if (!pluginOptions || !pluginOptions.enabled) return;
    const ctx = chart.ctx;
    const meta = chart.getDatasetMeta(0);
    if (!meta || !meta.data || meta.data.length === 0) return;

    const dataset = chart.data.datasets[0];
    const rawData = dataset.data as number[];
    const total = rawData.reduce((a, b) => (a || 0) + (b || 0), 0);
    if (total <= 0) return;

    ctx.save();
    meta.data.forEach((element: any, index: number) => {
      const val = rawData[index];
      if (val <= 0) return;
      const pct = Math.round((val / total) * 100);
      if (pct < 3) return;

      const center = element.getCenterPoint();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 4;
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 12.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${pct}%`, center.x, center.y);
    });
    ctx.restore();
  }
};

// Register custom 3D plugins
ChartJS.register(isometric3DPlugin, donut3DPlugin, piePercentPlugin);

export function DeliveryAnalyticsView() {
  const { user, setUser } = useAuthStore();
  const [viewConfig, setViewConfig] = useState<AnalyticsViewConfig>(() =>
    loadInitialViewConfig((user as any)?.preferences)
  );
  const [viewMenuOpen, setViewMenuOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<'overview' | 'employee' | 'project' | 'analysis'>('overview');
  const [timeframe, setTimeframe] = useState<'all' | 'month' | 'week'>('all');

  const pickSupportedDefault = <T extends ChartViewMode>(supported: readonly T[], cfg: AnalyticsViewConfig): T => {
    if (supported.includes(cfg.defaultMode as T) && cfg.enabledModes[cfg.defaultMode]) {
      return cfg.defaultMode as T;
    }
    return '2d' as T;
  };

  // Overview states (default to clean 2D unless configured otherwise)
  const [overviewColMode, setOverviewColMode] = useState<'3d' | '2d' | 'area'>(() =>
    pickSupportedDefault(['2d', '3d', 'area'] as const, loadInitialViewConfig((user as any)?.preferences))
  );
  const [overviewDonutMode, setOverviewDonutMode] = useState<'3d' | 'pie_pct' | '2d' | 'area'>(() =>
    pickSupportedDefault(['2d', 'pie_pct', '3d', 'area'] as const, loadInitialViewConfig((user as any)?.preferences))
  );
  const [overviewPriorityMode, setOverviewPriorityMode] = useState<'3d' | 'pie_pct' | '2d' | 'area'>(() =>
    pickSupportedDefault(['2d', 'pie_pct', '3d', 'area'] as const, loadInitialViewConfig((user as any)?.preferences))
  );
  const [currentPriorityProject, setCurrentPriorityProject] = useState<string>('All');

  // Project tab states
  const [selectedProjectName, setSelectedProjectName] = useState<string>('');
  const [projDonutMode, setProjDonutMode] = useState<'3d' | 'pie_pct' | '2d'>(() =>
    pickSupportedDefault(['2d', 'pie_pct', '3d'] as const, loadInitialViewConfig((user as any)?.preferences))
  );

  // Sync if user preferences arrive/change
  const userAnalyticsPrefs = (user as any)?.preferences?.analytics_views;
  useEffect(() => {
    if (userAnalyticsPrefs) {
      const normalized = normalizeViewConfig(userAnalyticsPrefs);
      setViewConfig(normalized);
    }
  }, [userAnalyticsPrefs]);

  // Keep each chart's active mode valid whenever enabledModes changes
  useEffect(() => {
    if (!viewConfig.enabledModes[overviewColMode]) {
      setOverviewColMode(pickSupportedDefault(['2d', '3d', 'area'] as const, viewConfig));
    }
    if (!viewConfig.enabledModes[overviewDonutMode]) {
      setOverviewDonutMode(pickSupportedDefault(['2d', 'pie_pct', '3d', 'area'] as const, viewConfig));
    }
    if (!viewConfig.enabledModes[overviewPriorityMode]) {
      setOverviewPriorityMode(pickSupportedDefault(['2d', 'pie_pct', '3d', 'area'] as const, viewConfig));
    }
    if (!viewConfig.enabledModes[projDonutMode]) {
      setProjDonutMode(pickSupportedDefault(['2d', 'pie_pct', '3d'] as const, viewConfig));
    }
  }, [viewConfig, overviewColMode, overviewDonutMode, overviewPriorityMode, projDonutMode]);

  const saveViewConfig = (nextRaw: AnalyticsViewConfig) => {
    const next = normalizeViewConfig(nextRaw);
    setViewConfig(next);
    try {
      localStorage.setItem(VIEW_CONFIG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    const existingPrefs = ((user as any)?.preferences || {}) as Record<string, any>;
    authApi
      .updateMe({ preferences: { ...existingPrefs, analytics_views: next } })
      .then((res) => {
        if (res?.data) setUser(res.data);
      })
      .catch(() => {
        // Local persistence still applies even if background sync fails
      });
  };

  const toggleViewModeEnabled = (mode: ChartViewMode) => {
    if (mode === '2d') return; // 2D always stays available as the clear baseline
    const nextEnabled = !viewConfig.enabledModes[mode];
    const nextConfig: AnalyticsViewConfig = {
      defaultMode:
        !nextEnabled && viewConfig.defaultMode === mode ? '2d' : viewConfig.defaultMode,
      enabledModes: {
        ...viewConfig.enabledModes,
        [mode]: nextEnabled,
      },
    };
    saveViewConfig(nextConfig);
  };

  const handleDefaultModeChange = (mode: ChartViewMode) => {
    const nextConfig: AnalyticsViewConfig = {
      defaultMode: mode,
      enabledModes: {
        ...viewConfig.enabledModes,
        [mode]: true,
      },
    };
    saveViewConfig(nextConfig);
    if (['2d', '3d', 'area'].includes(mode)) setOverviewColMode(mode as '2d' | '3d' | 'area');
    setOverviewDonutMode(mode);
    setOverviewPriorityMode(mode);
    if (['2d', 'pie_pct', '3d'].includes(mode)) setProjDonutMode(mode as '2d' | 'pie_pct' | '3d');
  };

  // Employee tab states
  const [selectedEmpName, setSelectedEmpName] = useState<string>('');

  // Fetch live delivery analytics from API
  const { data: analyticsRes, isLoading } = useQuery({
    queryKey: ['deliveryAnalytics', timeframe],
    queryFn: () => projectManagerService.getDeliveryAnalytics(timeframe).then(res => res.data),
    staleTime: 60000,
  });

  const DATA = analyticsRes || {
    employees: [],
    projects: [],
    statusByProject: {},
    moduleByProject: [],
    milestones: [],
    attendanceTrend: [],
    empProj: []
  };

  // Canvas Refs
  const chartStatusByProjectRef = useRef<HTMLCanvasElement | null>(null);
  const chartStatusPieRef = useRef<HTMLCanvasElement | null>(null);
  const chartPriorityPieRef = useRef<HTMLCanvasElement | null>(null);
  const chartTaskTypeBarRef = useRef<HTMLCanvasElement | null>(null);

  const chartEmpBarRef = useRef<HTMLCanvasElement | null>(null);
  const chartEmpDetailRadarRef = useRef<HTMLCanvasElement | null>(null);
  const chartEmpDetailPieRef = useRef<HTMLCanvasElement | null>(null);

  const chartProjStatusRef = useRef<HTMLCanvasElement | null>(null);
  const chartProjModulesRef = useRef<HTMLCanvasElement | null>(null);

  const chartRadarRef = useRef<HTMLCanvasElement | null>(null);
  const chartStackedAreaRef = useRef<HTMLCanvasElement | null>(null);
  const chartDeptStackedLineRef = useRef<HTMLCanvasElement | null>(null);
  const chartProjColumnLineRef = useRef<HTMLCanvasElement | null>(null);
  const chartParetoRef = useRef<HTMLCanvasElement | null>(null);
  const chartDesignationPolarRef = useRef<HTMLCanvasElement | null>(null);
  const chartDeptBarRef = useRef<HTMLCanvasElement | null>(null);

  // Active chart instances cache
  const chartInstances = useRef<Record<string, ChartJS | null>>({});

  const destroyChart = (key: string) => {
    if (chartInstances.current[key]) {
      chartInstances.current[key]!.destroy();
      chartInstances.current[key] = null;
    }
  };

  // Initialize selected project once data loads
  useEffect(() => {
    if (DATA.projects?.length > 0 && !selectedProjectName) {
      setSelectedProjectName(DATA.projects[0].project_name);
    }
  }, [DATA.projects, selectedProjectName]);

  // Clean up all charts on unmount
  useEffect(() => {
    return () => {
      Object.keys(chartInstances.current).forEach(destroyChart);
    };
  }, []);

  // ---------------- Render Overview Charts ----------------
  useEffect(() => {
    if (activeTab !== 'overview' || !DATA.statusByProject) return;

    const projNames = Object.keys(DATA.statusByProject);
    if (!projNames.length) return;

    const statusTotals: Record<string, number> = {};
    projNames.forEach((p: string) => {
      const s = DATA.statusByProject[p] || {};
      Object.entries(s).forEach(([k, v]) => {
        statusTotals[k] = (statusTotals[k] || 0) + (v as number);
      });
    });

    // 1. Task Status by Project Chart
    destroyChart('statusByProject');
    if (chartStatusByProjectRef.current) {
      const isAreaCol = overviewColMode === 'area';
      const statusSeries = ['completed', 'in_progress', 'not_started', 'blocked'];
      const datasets = isAreaCol
        ? buildOrderedAreaDatasets(
            statusSeries.map((st) => ({
              label: st.replace('_', ' '),
              color: COLORS[st] || '#64748b',
              data: projNames.map((p: string) => (DATA.statusByProject[p] || {})[st] || 0),
              pointRadius: 3,
            }))
          )
        : statusSeries.map((st) => ({
            label: st.replace('_', ' '),
            backgroundColor: COLORS[st],
            data: projNames.map((p: string) => {
              const val = (DATA.statusByProject[p] || {})[st] || 0;
              return val === 0 ? null : val;
            }),
            borderRadius: overviewColMode === '3d' ? 0 : 4,
            borderSkipped: false,
            maxBarThickness: overviewColMode === '3d' ? 38 : 42,
            minBarLength: 4,
          }));

      const cfg: any = {
        type: isAreaCol ? 'line' : 'bar',
        data: {
          labels: projNames,
          datasets,
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            isometric3D: { enabled: overviewColMode === '3d', depthX: 12, depthY: 10 },
            legend: {
              position: 'bottom',
              labels: { font: { weight: 'bold', size: 11 } }
            }
          },
          scales: {
            x: {
              stacked: !isAreaCol,
              grid: { display: false },
              ticks: { font: { weight: 'bold', size: 11 }, color: '#475569', maxRotation: 0, autoSkip: false }
            },
            y: {
              stacked: !isAreaCol,
              beginAtZero: true,
              border: { dash: [4, 4], color: '#e2e8f0' },
              grid: { color: '#f1f5f9' },
              ticks: { font: { weight: 'normal', size: 11 }, color: '#64748b' }
            }
          }
        }
      };
      chartInstances.current['statusByProject'] = new ChartJS(chartStatusByProjectRef.current, cfg);
    }

    // 2. Overall Task Mix Chart
    destroyChart('statusPie');
    if (chartStatusPieRef.current) {
      const isDonut = overviewDonutMode !== 'pie_pct';
      const is3D = overviewDonutMode === '3d';
      const isPiePct = overviewDonutMode === 'pie_pct';
      const isAreaPie = overviewDonutMode === 'area';

      if (isAreaPie) {
        const mockDates = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7'];
        chartInstances.current['statusPie'] = new ChartJS(chartStatusPieRef.current, {
          type: 'line',
          data: {
            labels: mockDates,
            datasets: buildOrderedAreaDatasets(
              Object.keys(statusTotals).map((st) => {
                const base = (statusTotals[st] || 0) / 7;
                return {
                  label: st.replace('_', ' '),
                  color: COLORS[st] || '#64748b',
                  pointRadius: 0,
                  data: mockDates.map((_, idx) => Math.round(base + (idx * base * 0.1))),
                };
              })
            ),
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', labels: { font: { weight: 'bold', size: 11 } } } },
            scales: {
              x: { stacked: false, grid: { display: false } },
              y: { stacked: false, beginAtZero: true, grid: { color: '#f1f5f9' }, border: { dash: [4, 4] } }
            }
          }
        } as any);
      } else {
        chartInstances.current['statusPie'] = new ChartJS(chartStatusPieRef.current, {
          type: isDonut ? 'doughnut' : 'pie',
          data: {
            labels: Object.keys(statusTotals).map(s => s.replace('_', ' ')),
            datasets: [{
              data: Object.values(statusTotals),
              backgroundColor: Object.keys(statusTotals).map(s => COLORS[s] || '#64748b'),
              borderWidth: 2,
              borderColor: '#ffffff',
              hoverOffset: is3D ? 0 : 4
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: isDonut ? (is3D ? '54%' : '72%') : '0%',
            layout: { padding: is3D ? { top: 12, bottom: 24, left: 36, right: 36 } : 8 },
            plugins: {
              donut3D: { enabled: is3D, depth: 20, scaleY: 0.58, cutoutRate: 0.54 },
              piePercent: { enabled: isPiePct },
              legend: {
                position: 'bottom',
                display: !is3D,
                labels: { font: { weight: 'bold', size: 11 } }
              }
            }
          }
        } as any);
      }
    }

    // 3. Priority Donut / Pie
    destroyChart('priorityPie');
    if (chartPriorityPieRef.current) {
      let priorityData: Record<string, number> = DATA.priority_counts || { Critical: 0, High: 0, Medium: 0, Low: 0 };
      if (currentPriorityProject !== 'All') {
        const p = (DATA.projects || []).find((x: any) => x.project_name === currentPriorityProject);
        const count = p ? p.total_tasks : 0;
        const scale = count / (DATA.projects?.reduce((s: number, x: any) => s + x.total_tasks, 0) || 708);
        priorityData = {
          Critical: Math.max(0, Math.round(45 * scale * 1.1)),
          High: Math.max(0, Math.round(180 * scale * 1.05)),
          Medium: Math.max(0, Math.round(350 * scale * 0.95)),
          Low: Math.max(0, Math.round(133 * scale))
        };
      }
      const priorityColors = ['#ef4444', '#f59e0b', '#3b82f6', '#10b981'];
      const isPriDonut = overviewPriorityMode !== 'pie_pct';
      const isPri3D = overviewPriorityMode === '3d';
      const isPriPiePct = overviewPriorityMode === 'pie_pct';
      const isPriArea = overviewPriorityMode === 'area';

      if (isPriArea) {
        const mockDates = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7'];
        chartInstances.current['priorityPie'] = new ChartJS(chartPriorityPieRef.current, {
          type: 'line',
          data: {
            labels: mockDates,
            datasets: buildOrderedAreaDatasets(
              Object.keys(priorityData).map((st, i) => {
                const base = priorityData[st] / 7;
                return {
                  label: st,
                  color: priorityColors[i] || '#3b82f6',
                  pointRadius: 0,
                  data: mockDates.map((_, idx) => Math.round(base + (idx * base * 0.1))),
                };
              })
            ),
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', labels: { font: { weight: 'bold', size: 11 } } } },
            scales: {
              x: { stacked: false, grid: { display: false } },
              y: { stacked: false, beginAtZero: true, grid: { color: '#f1f5f9' }, border: { dash: [4, 4] } }
            }
          }
        } as any);
      } else {
        chartInstances.current['priorityPie'] = new ChartJS(chartPriorityPieRef.current, {
          type: isPriDonut ? 'doughnut' : 'pie',
          data: {
            labels: Object.keys(priorityData),
            datasets: [{
              data: Object.values(priorityData),
              backgroundColor: priorityColors,
              borderWidth: 2,
              borderColor: '#ffffff',
              hoverOffset: isPri3D ? 0 : 4
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: isPriDonut ? (isPri3D ? '54%' : '72%') : '0%',
            layout: { padding: isPri3D ? { top: 12, bottom: 24, left: 36, right: 36 } : 8 },
            plugins: {
              donut3D: { enabled: isPri3D, depth: 20, scaleY: 0.58, cutoutRate: 0.54 },
              piePercent: { enabled: isPriPiePct },
              legend: {
                position: 'bottom',
                display: !isPri3D,
                labels: { font: { weight: 'bold', size: 11 } }
              }
            }
          }
        } as any);
      }
    }

    // 4. Tasks by Type Bar
    destroyChart('taskTypeBar');
    if (chartTaskTypeBarRef.current) {
      const taskTypeData = DATA.type_counts || { Feature: 0, Bug: 0, Enhancement: 0, 'Tech Debt': 0 };
      const taskTypeColors = ['#8b5cf6', '#ef4444', '#10b981', '#64748b'];
      chartInstances.current['taskTypeBar'] = new ChartJS(chartTaskTypeBarRef.current, {
        type: 'bar',
        data: {
          labels: Object.keys(taskTypeData),
          datasets: [{
            label: 'Tasks',
            data: Object.values(taskTypeData),
            backgroundColor: taskTypeColors,
            borderRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { font: { weight: 'bold', size: 11 } } },
            y: { border: { dash: [4, 4] }, grid: { color: '#f1f5f9' }, ticks: { font: { weight: 'normal', size: 11 } } }
          }
        }
      } as any);
    }
  }, [activeTab, overviewColMode, overviewDonutMode, overviewPriorityMode, currentPriorityProject, DATA]);

  // ---------------- Render Employee Performance Tab ----------------
  useEffect(() => {
    if (activeTab !== 'employee' || !DATA.employees?.length) return;

    // Top Contributors horizontal bar
    destroyChart('empBar');
    if (chartEmpBarRef.current) {
      const top10 = [...DATA.employees].sort((a: any, b: any) => b.tasks_completed - a.tasks_completed).slice(0, 10);
      chartInstances.current['empBar'] = new ChartJS(chartEmpBarRef.current, {
        type: 'bar',
        data: {
          labels: top10.map((e: any) => e.employee_name),
          datasets: [
            { label: 'Completed', data: top10.map((e: any) => e.tasks_completed), backgroundColor: '#10b981', borderRadius: 4, barPercentage: 0.7 },
            { label: 'Assigned', data: top10.map((e: any) => e.tasks_assigned), backgroundColor: '#e2e8f0', borderRadius: 4, barPercentage: 0.7 }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { font: { weight: 'bold' } } }
          },
          scales: {
            x: { grid: { color: '#f1f5f9' }, border: { dash: [4, 4] } },
            y: { grid: { display: false }, ticks: { font: { weight: 'bold' } } }
          }
        }
      } as any);
    }

    // Individual Employee Charts if selected
    if (selectedEmpName) {
      const emp = DATA.employees.find((e: any) => e.employee_name === selectedEmpName);
      if (emp) {
        // 3D Bar Radar/Metrics
        destroyChart('empDetailRadar');
        if (chartEmpDetailRadarRef.current) {
          chartInstances.current['empDetailRadar'] = new ChartJS(chartEmpDetailRadarRef.current, {
            type: 'bar',
            data: {
              labels: ['Assigned', 'Completed', 'Overdue', 'Reworks', 'Attendance (÷4)'],
              datasets: [{
                label: 'Count',
                data: [emp.tasks_assigned, emp.tasks_completed, emp.tasks_overdue, emp.reworks, Math.round(emp['attendance_%'] / 4)],
                backgroundColor: ['#94a3b8', '#1d63ff', '#f59e0b', '#dc2626', '#6366f1'],
                borderRadius: 3,
                barPercentage: 0.55
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              scales: {
                x: { grid: { display: false }, ticks: { font: { size: 11, weight: 'bold' } } },
                y: { beginAtZero: true, grid: { color: '#f1f5f9' }, border: { dash: [4, 4] }, ticks: { font: { size: 10 } } }
              },
              plugins: {
                legend: { display: false },
                isometric3D: { enabled: true, depthX: 10, depthY: 8 }
              }
            }
          } as any);
        }

        // 2D Pie / Donut with DataLabels
        destroyChart('empDetailPie');
        if (chartEmpDetailPieRef.current) {
          chartInstances.current['empDetailPie'] = new ChartJS(chartEmpDetailPieRef.current, {
            type: 'pie',
            data: {
              labels: ['Completed', 'In Progress', 'Blocked', 'Not Started'],
              datasets: [{
                data: [
                  emp.tasks_completed,
                  emp.tasks_in_progress || 0,
                  emp.tasks_blocked || 0,
                  Math.max(0, emp.tasks_assigned - emp.tasks_completed - (emp.tasks_in_progress || 0) - (emp.tasks_blocked || 0))
                ],
                backgroundColor: [COLORS.completed, COLORS.in_progress, COLORS.blocked, COLORS.not_started],
                borderWidth: 3,
                borderColor: '#ffffff',
                hoverOffset: 8
              }]
            },
            plugins: [ChartDataLabels as any],
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { position: 'bottom', labels: { boxWidth: 10, padding: 14, font: { size: 11, weight: 'bold' } } },
                datalabels: {
                  color: '#ffffff',
                  font: { weight: 'bold', size: 14 },
                  formatter: (value: number, ctx: any) => {
                    let sum = 0;
                    const dataArr = ctx.chart.data.datasets[0].data as number[];
                    dataArr.forEach((d: number) => { sum += (d || 0); });
                    if (value === 0 || sum === 0) return null;
                    return (value * 100 / sum).toFixed(0) + '%';
                  }
                }
              }
            }
          } as any);
        }
      }
    }
  }, [activeTab, DATA, selectedEmpName]);

  // ---------------- Render Project Drill-Down Tab ----------------
  useEffect(() => {
    if (activeTab !== 'project' || !selectedProjectName || !DATA.projects?.length) return;

    const st = DATA.statusByProject[selectedProjectName] || {};
    const labels = Object.keys(st).filter(k => (st[k] as number) > 0);
    const isDonut = projDonutMode !== 'pie_pct';
    const is3D = projDonutMode === '3d';
    const isPiePct = projDonutMode === 'pie_pct';

    // Status Donut
    destroyChart('projStatus');
    if (chartProjStatusRef.current) {
      chartInstances.current['projStatus'] = new ChartJS(chartProjStatusRef.current, {
        type: isDonut ? 'doughnut' : 'pie',
        data: {
          labels: labels.map(l => l.replace('_', ' ')),
          datasets: [{
            data: labels.map(l => st[l] as number),
            backgroundColor: labels.map(l => COLORS[l] || '#64748b'),
            borderWidth: 2,
            borderColor: '#ffffff',
            hoverOffset: is3D ? 0 : 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: isDonut ? (is3D ? '54%' : '70%') : '0%',
          layout: { padding: is3D ? { top: 10, bottom: 20, left: 30, right: 30 } : 6 },
          plugins: {
            donut3D: { enabled: is3D, depth: 18, scaleY: 0.58, cutoutRate: 0.54 },
            piePercent: { enabled: isPiePct },
            legend: {
              position: 'bottom',
              display: !is3D,
              labels: { font: { weight: 'bold' } }
            }
          }
        }
      } as any);
    }

    // Modules Bar
    destroyChart('projModules');
    if (chartProjModulesRef.current) {
      const mods = (DATA.moduleByProject || [])
        .filter((m: any) => m.project_name === selectedProjectName)
        .sort((a: any, b: any) => b.count - a.count);

      chartInstances.current['projModules'] = new ChartJS(chartProjModulesRef.current, {
        type: 'bar',
        data: {
          labels: mods.map((m: any) => m.area_module),
          datasets: [{
            data: mods.map((m: any) => m.count),
            backgroundColor: '#4f46e5',
            borderRadius: 4,
            barPercentage: 0.65
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { color: '#f1f5f9' }, border: { dash: [4, 4] } },
            y: { grid: { display: false }, ticks: { font: { weight: 'bold' } } }
          }
        }
      } as any);
    }
  }, [activeTab, selectedProjectName, projDonutMode, DATA]);

  // ---------------- Render Deep Analysis Tab ----------------
  useEffect(() => {
    if (activeTab !== 'analysis' || !DATA.employees?.length) return;

    const emps = DATA.employees;
    const projs = DATA.projects;
    const projNames2 = projs.map((p: any) => p.project_name);

    // 1. Radar: Top 6 Contributors
    destroyChart('radar');
    if (chartRadarRef.current) {
      const top6 = [...emps].sort((a: any, b: any) => b.tasks_completed - a.tasks_completed).slice(0, 6);
      const maxCycle = Math.max(...emps.map((e: any) => e.avg_cycle_time_days || 0), 1);
      const maxReworkRatio = Math.max(...emps.map((e: any) => (e.tasks_assigned ? e.reworks / e.tasks_assigned : 0)), 0.01);
      const maxThroughput = Math.max(...emps.map((x: any) => x.tasks_completed), 1);

      const radarPalette = ['#4f46e5', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'];

      chartInstances.current['radar'] = new ChartJS(chartRadarRef.current, {
        type: 'radar',
        data: {
          labels: ['Completion', 'Attendance', 'Speed', 'Quality', 'Throughput'],
          datasets: top6.map((e: any, i: number) => {
            const completion = e['completion_rate_%'];
            const attendance = e['attendance_%'];
            const speed = 100 * (1 - (e.avg_cycle_time_days || 0) / maxCycle);
            const quality = 100 * (1 - (e.tasks_assigned ? e.reworks / e.tasks_assigned : 0) / maxReworkRatio);
            const throughput = 100 * e.tasks_completed / maxThroughput;

            return {
              label: e.employee_name,
              data: [completion, attendance, speed, quality, throughput],
              borderColor: radarPalette[i % radarPalette.length],
              backgroundColor: radarPalette[i % radarPalette.length] + '20',
              pointRadius: 3,
              borderWidth: 2
            };
          })
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { boxWidth: 8, font: { size: 10.5, weight: 'bold' } } } },
          scales: {
            r: {
              min: 0,
              max: 100,
              ticks: { display: false },
              grid: { color: '#e2e8f0' },
              pointLabels: { font: { size: 11, weight: 'bold' } }
            }
          }
        }
      } as any);
    }

    // 2. Pareto Chart: Quality Concentrations
    destroyChart('pareto');
    if (chartParetoRef.current) {
      const byRework = [...emps].sort((a: any, b: any) => b.reworks - a.reworks).slice(0, 12);
      const totalRework = emps.reduce((s: number, e: any) => s + e.reworks, 0) || 1;
      let cum = 0;
      const cumPct = byRework.map((e: any) => {
        cum += e.reworks;
        return +(cum / totalRework * 100).toFixed(1);
      });

      chartInstances.current['pareto'] = new ChartJS(chartParetoRef.current, {
        data: {
          labels: byRework.map((e: any) => e.employee_name),
          datasets: [
            { type: 'bar', label: 'Reworks', data: byRework.map((e: any) => e.reworks), backgroundColor: '#ef4444', borderRadius: 4, order: 2, barPercentage: 0.65 },
            { type: 'line', label: 'Cumulative %', data: cumPct, borderColor: '#4f46e5', backgroundColor: '#4f46e5', yAxisID: 'y1', tension: 0.3, pointRadius: 3, borderWidth: 2, order: 1 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { font: { weight: 'bold' } } } },
          scales: {
            x: { grid: { display: false }, ticks: { font: { weight: 'bold' } } },
            y: { title: { display: true, text: 'Reworks', font: { weight: 'bold' } }, grid: { color: '#f1f5f9' }, border: { dash: [4, 4] } },
            y1: { position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false }, title: { display: true, text: 'Cumulative %', font: { weight: 'bold' } } }
          }
        }
      } as any);
    }

    // 3. Area Status by Project (smallest curve in front, largest at back)
    destroyChart('stackedArea');
    if (chartStackedAreaRef.current) {
      const statusKeysArea = ['completed', 'in_progress', 'not_started', 'blocked'];
      chartInstances.current['stackedArea'] = new ChartJS(chartStackedAreaRef.current, {
        type: 'line',
        data: {
          labels: projNames2,
          datasets: buildOrderedAreaDatasets(
            statusKeysArea.map((st) => ({
              label: st.replace('_', ' '),
              color: COLORS[st] || '#64748b',
              data: projNames2.map((p: string) => (DATA.statusByProject[p] || {})[st] || 0),
              pointRadius: 3,
            }))
          ),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { font: { weight: 'bold' } } } },
          scales: {
            x: { stacked: false, grid: { display: false }, ticks: { font: { weight: 'bold' } } },
            y: { stacked: false, beginAtZero: true, title: { display: true, text: 'Tasks', font: { weight: 'bold' } }, grid: { color: '#f1f5f9' }, border: { dash: [4, 4] } }
          }
        }
      } as any);
    }

    // 4. Department Volume + Completion %
    destroyChart('deptStackedLine');
    const deptAgg: Record<string, any> = {};
    emps.forEach((e: any) => {
      const d = e.department || 'Unassigned';
      deptAgg[d] = deptAgg[d] || { assigned: 0, completed: 0, headcount: 0, attendance: 0 };
      deptAgg[d].assigned += e.tasks_assigned;
      deptAgg[d].completed += e.tasks_completed;
      deptAgg[d].headcount += 1;
      deptAgg[d].attendance += e['attendance_%'];
    });
    const deptNames = Object.keys(deptAgg);

    if (chartDeptStackedLineRef.current) {
      const deptRemaining = deptNames.map(d => deptAgg[d].assigned - deptAgg[d].completed);
      chartInstances.current['deptStackedLine'] = new ChartJS(chartDeptStackedLineRef.current, {
        data: {
          labels: deptNames,
          datasets: [
            { type: 'bar', label: 'Completed', data: deptNames.map(d => deptAgg[d].completed), backgroundColor: '#10b981', stack: 's', borderRadius: 4, order: 2, barPercentage: 0.6 },
            { type: 'bar', label: 'Remaining', data: deptRemaining, backgroundColor: '#cbd5e1', stack: 's', borderRadius: 4, order: 2, barPercentage: 0.6 },
            {
              type: 'line',
              label: 'Completion %',
              data: deptNames.map(d => +(deptAgg[d].completed / (deptAgg[d].assigned || 1) * 100).toFixed(1)),
              borderColor: '#4f46e5',
              backgroundColor: '#4f46e5',
              yAxisID: 'y1',
              tension: 0.3,
              pointRadius: 4,
              borderWidth: 2,
              order: 1
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { font: { weight: 'bold' } } } },
          scales: {
            x: { stacked: true, grid: { display: false }, ticks: { font: { weight: 'bold' } } },
            y: { stacked: true, title: { display: true, text: 'Tasks', font: { weight: 'bold' } }, grid: { color: '#f1f5f9' }, border: { dash: [4, 4] } },
            y1: { position: 'right', min: 0, max: 105, grid: { drawOnChartArea: false }, title: { display: true, text: 'Completion %', font: { weight: 'bold' } } }
          }
        }
      } as any);
    }

    // 5. Column + Line Project Progress
    destroyChart('projColumnLine');
    if (chartProjColumnLineRef.current) {
      const projsWithTasks = projs.filter((p: any) => p.total_tasks > 0);
      chartInstances.current['projColumnLine'] = new ChartJS(chartProjColumnLineRef.current, {
        data: {
          labels: projsWithTasks.map((p: any) => p.project_name),
          datasets: [
            { type: 'bar', label: 'Total Tasks', data: projsWithTasks.map((p: any) => p.total_tasks), backgroundColor: '#cbd5e1', borderRadius: 4, order: 2, barPercentage: 0.6 },
            {
              type: 'line',
              label: 'Progress %',
              data: projsWithTasks.map((p: any) => p['progress_%']),
              borderColor: '#f59e0b',
              backgroundColor: '#f59e0b',
              yAxisID: 'y1',
              tension: 0.3,
              pointRadius: 4,
              borderWidth: 2,
              order: 1
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { font: { weight: 'bold' } } } },
          scales: {
            x: { grid: { display: false }, ticks: { font: { weight: 'bold' } } },
            y: { title: { display: true, text: 'Total Tasks', font: { weight: 'bold' } }, grid: { color: '#f1f5f9' }, border: { dash: [4, 4] } },
            y1: { position: 'right', min: 0, max: 105, grid: { drawOnChartArea: false }, title: { display: true, text: 'Progress %', font: { weight: 'bold' } } }
          }
        }
      } as any);
    }

    // 6. Polar Area Mix by Designation
    destroyChart('designationPolar');
    if (chartDesignationPolarRef.current) {
      const byDesig: Record<string, number> = {};
      emps.forEach((e: any) => {
        const d = e.designation || 'Unspecified';
        byDesig[d] = (byDesig[d] || 0) + e.tasks_assigned;
      });

      chartInstances.current['designationPolar'] = new ChartJS(chartDesignationPolarRef.current, {
        type: 'polarArea',
        data: {
          labels: Object.keys(byDesig),
          datasets: [{
            data: Object.values(byDesig),
            backgroundColor: ['#4f46e5', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#94a3b8'],
            borderWidth: 2,
            borderColor: '#ffffff'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { font: { weight: 'bold', size: 10.5 } } } }
        }
      } as any);
    }

    // 7. Department Rollup
    destroyChart('deptBar');
    if (chartDeptBarRef.current) {
      chartInstances.current['deptBar'] = new ChartJS(chartDeptBarRef.current, {
        type: 'bar',
        data: {
          labels: deptNames,
          datasets: [
            { label: 'Completion Rate %', data: deptNames.map(d => +(deptAgg[d].completed / (deptAgg[d].assigned || 1) * 100).toFixed(1)), backgroundColor: '#10b981', borderRadius: 4, barPercentage: 0.6 },
            { label: 'Avg Attendance %', data: deptNames.map(d => +(deptAgg[d].attendance / (deptAgg[d].headcount || 1)).toFixed(1)), backgroundColor: '#4f46e5', borderRadius: 4, barPercentage: 0.6 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { font: { weight: 'bold' } } } },
          scales: {
            x: { grid: { display: false }, ticks: { font: { weight: 'bold' } } },
            y: { min: 0, max: 105, grid: { color: '#f1f5f9' }, border: { dash: [4, 4] } }
          }
        }
      } as any);
    }
  }, [activeTab, DATA]);

  // Derived Overview Metrics
  const totalTasks = DATA.projects?.reduce((s: number, p: any) => s + p.total_tasks, 0) || 0;
  const totalCompleted = DATA.projects?.reduce((s: number, p: any) => s + p.completed, 0) || 0;
  const totalOverdue = DATA.projects?.reduce((s: number, p: any) => s + p.overdue, 0) || 0;
  const overallCompletionRate = totalTasks > 0 ? (totalCompleted / totalTasks * 100).toFixed(1) : '0';

  // Derived Employee Metrics
  const empTotalAssigned = DATA.employees?.reduce((s: number, e: any) => s + e.tasks_assigned, 0) || 1;
  const empTotalCompleted = DATA.employees?.reduce((s: number, e: any) => s + e.tasks_completed, 0) || 0;
  const teamCompletionRate = (empTotalCompleted / empTotalAssigned * 100).toFixed(1);
  const avgCycleTime = DATA.employees?.length ? (DATA.employees.reduce((s: number, e: any) => s + (e.avg_cycle_time_days || 0), 0) / DATA.employees.length).toFixed(1) : '0';
  const topContributor = DATA.employees?.length ? [...DATA.employees].sort((a: any, b: any) => b.tasks_completed - a.tasks_completed)[0] : null;
  const avgAttendance = DATA.employees?.length ? (DATA.employees.reduce((s: number, e: any) => s + (e['attendance_%'] || 0), 0) / DATA.employees.length).toFixed(1) : '0';

  // Selected Project Details
  const activeProj = DATA.projects?.find((p: any) => p.project_name === selectedProjectName) || {
    total_tasks: 0,
    progress_pct: 0,
    completed: 0,
    contributors: 0,
    overdue: 0
  };
  const activeProjContribs = DATA.empProj?.filter((e: any) => e.project_name === selectedProjectName).sort((a: any, b: any) => b.total - a.total) || [];

  // Deep Analysis Metrics
  const eligibleEmps = DATA.employees?.filter((e: any) => e.tasks_assigned >= 5) || [];
  const bestQualityEmp = eligibleEmps.length ? [...eligibleEmps].sort((a: any, b: any) => (a.reworks / a.tasks_assigned) - (b.reworks / b.tasks_assigned))[0] : null;
  const busiestEmp = DATA.employees?.length ? [...DATA.employees].sort((a: any, b: any) => b.tasks_assigned - a.tasks_assigned)[0] : null;
  const riskiestProject = DATA.projects?.filter((p: any) => p.total_tasks > 3).sort((a: any, b: any) => (b.overdue / b.total_tasks) - (a.overdue / a.total_tasks))[0];
  const totalReworksLogged = DATA.employees?.reduce((s: number, e: any) => s + (e.reworks || 0), 0) || 0;

  // Heatmap Data
  const projNamesList = (DATA.projects || []).map((p: any) => p.project_name);
  const empNamesInMatrix = [...new Set((DATA.empProj || []).map((r: any) => r.assignee_name))] as string[];

  const heatColor = (rate: number | null) => {
    if (rate == null) return '';
    if (rate >= 95) return '#10b981';
    if (rate >= 85) return '#34d399';
    if (rate >= 70) return '#f59e0b';
    return '#ef4444';
  };

  // Pipeline Funnel
  const funnelTotals: Record<string, number> = { not_started: 0, in_progress: 0, in_review: 0, blocked: 0, completed: 0 };
  Object.values(DATA.statusByProject || {}).forEach((st: any) => {
    Object.entries(st).forEach(([k, v]) => {
      if (funnelTotals[k] != null) funnelTotals[k] += (v as number);
    });
  });
  const funnelSteps = [
    { label: 'Not Started', val: funnelTotals.not_started, color: '#94a3b8' },
    { label: 'In Progress & Review', val: funnelTotals.in_progress + funnelTotals.in_review, color: '#3b82f6' },
    { label: 'Blocked', val: funnelTotals.blocked, color: '#ef4444' },
    { label: 'Completed', val: funnelTotals.completed, color: '#10b981' },
  ];
  const maxFunnelVal = Math.max(...funnelSteps.map(s => s.val), 1);

  // Leaderboard
  const rankedEmps = [...eligibleEmps].sort((a: any, b: any) => b['completion_rate_%'] - a['completion_rate_%']);
  const topPerformers = rankedEmps.slice(0, 5);
  const bottomPerformers = [...rankedEmps].slice(-5).reverse();
  const medalIcons = ['🥇', '🥈', '🥉'];

  const selectedEmpObj = DATA.employees?.find((e: any) => e.employee_name === selectedEmpName);

  const renderModeSwitcher = <T extends ChartViewMode>(
    currentMode: T,
    onChange: (mode: T) => void,
    options: Array<{ id: T; label: string }>
  ) => {
    const visibleOptions = options.filter((opt) => viewConfig.enabledModes[opt.id]);
    if (visibleOptions.length <= 1) return null;
    return (
      <div className="flex gap-1 bg-slate-50 p-1 rounded-lg border border-slate-200">
        {visibleOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`px-2 py-1 text-[11px] font-bold rounded cursor-pointer transition-colors ${
              currentMode === opt.id
                ? 'bg-indigo-50 text-indigo-600 border border-indigo-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 space-y-4">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-sm font-semibold text-slate-500">Loading delivery analytics models...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans text-slate-800">
      {/* Standardized PageHeader matching all tabs */}
      <PageHeader
        title={
          <span className="flex items-center gap-2.5">
            <span>Analytics</span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-600 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Live Intelligence
            </span>
          </span>
        }
        subtitle={`${DATA.employees?.length || 0} employees · ${DATA.projects?.length || 0} active projects · ${totalTasks} tasks tracked`}
        action={
          <div className="flex flex-wrap items-center gap-3 self-stretch md:self-auto">
            <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl overflow-x-auto">
              {[
                { id: 'overview', label: 'Executive Overview' },
                { id: 'employee', label: 'Employees' },
                { id: 'project', label: 'Projects' },
                { id: 'analysis', label: 'Deep Analysis' }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as any)}
              className="text-xs font-semibold bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-700 outline-none shadow-xs cursor-pointer"
            >
              <option value="all">All Time</option>
              <option value="month">This Month</option>
              <option value="week">This Week</option>
            </select>

            <div className="relative">
              <button
                type="button"
                onClick={() => setViewMenuOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer shadow-xs ${
                  viewMenuOpen
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal size={13} />
                <span>View Options</span>
              </button>

              {viewMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setViewMenuOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-xl z-50 p-4 space-y-3.5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900">Configurable Chart Views</p>
                        <p className="text-[11px] text-slate-500">Choose which plot types are available</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          saveViewConfig(DEFAULT_VIEW_CONFIG);
                          setOverviewColMode('2d');
                          setOverviewDonutMode('2d');
                          setOverviewPriorityMode('2d');
                          setProjDonutMode('2d');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-indigo-600 cursor-pointer"
                        title="Reset to 2D only"
                      >
                        <RotateCcw size={11} /> Reset
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Visible View Modes</p>
                      {(
                        [
                          { id: '2d', label: '2D View (Baseline)', locked: true },
                          { id: 'pie_pct', label: 'Pie % Labels', locked: false },
                          { id: 'area', label: 'Area Curves', locked: false },
                          { id: '3d', label: '3D Isometric / Donut', locked: false },
                        ] as const
                      ).map((opt) => {
                        const checked = viewConfig.enabledModes[opt.id];
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={opt.locked}
                            onClick={() => toggleViewModeEnabled(opt.id)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              checked
                                ? 'bg-indigo-50/70 border-indigo-200 text-indigo-900'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            } ${opt.locked ? 'opacity-80 cursor-default' : 'cursor-pointer'}`}
                          >
                            <span>{opt.label}</span>
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center border ${
                                checked ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check size={11} strokeWidth={3} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Default View Mode
                      </label>
                      <select
                        value={viewConfig.defaultMode}
                        onChange={(e) => handleDefaultModeChange(e.target.value as ChartViewMode)}
                        className="w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 outline-none cursor-pointer"
                      >
                        <option value="2d">2D (Clear &amp; Recommended)</option>
                        {viewConfig.enabledModes.pie_pct && <option value="pie_pct">Pie %</option>}
                        {viewConfig.enabledModes.area && <option value="area">Area</option>}
                        {viewConfig.enabledModes['3d'] && <option value="3d">3D</option>}
                      </select>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        }
      />

      {/* ================= TAB 1: EXECUTIVE OVERVIEW ================= */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* KPI Row */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {[
              { label: 'Active Projects', val: DATA.projects?.length || 0, sub: 'strategic initiatives' },
              { label: 'Total Tasks', val: totalTasks, sub: `✓ ${totalCompleted} completed` },
              { label: 'Overall Completion', val: `${overallCompletionRate}%`, sub: 'across all projects' },
              { label: 'Overdue Tasks', val: totalOverdue, sub: 'due date passed' },
              { label: 'Team Members', val: DATA.employees?.length || 0, sub: 'active delivery roster' },
            ].map((kpi, i) => (
              <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md transition-all relative overflow-hidden group">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 to-blue-500 opacity-80" />
                <div className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">{kpi.label}</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{kpi.val}</div>
                <div className="text-xs text-slate-500 mt-1 font-medium">{kpi.sub}</div>
              </div>
            ))}
          </div>

          {/* Row 1: Status by Project + Overall Task Mix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Task Status by Project */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  Task Status by Project
                  <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">real data</span>
                </h3>
                <div className="flex items-center gap-2">
                  {renderModeSwitcher(overviewColMode, setOverviewColMode, [
                    { id: '2d', label: '📄 2D Flat' },
                    { id: 'area', label: '📈 Area' },
                    { id: '3d', label: '🧊 3D View' },
                  ])}
                </div>
              </div>
              <div className="h-[290px] relative w-full">
                <canvas ref={chartStatusByProjectRef}></canvas>
              </div>
            </div>

            {/* Overall Task Mix Donut */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  Overall Task Mix
                  <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{totalTasks} tasks</span>
                </h3>
                {renderModeSwitcher(overviewDonutMode, setOverviewDonutMode, [
                  { id: '2d', label: '🍩 2D' },
                  { id: 'pie_pct', label: '🥧 Pie %' },
                  { id: 'area', label: '📈 Area' },
                  { id: '3d', label: '🧊 3D' },
                ])}
              </div>
              <div className="h-[290px] relative w-full">
                <canvas ref={chartStatusPieRef}></canvas>
              </div>
            </div>
          </div>

          {/* Row 2: Tasks by Priority + Tasks by Type */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Priority Donut */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  Tasks by Priority
                  <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{totalTasks} tasks</span>
                </h3>
                <div className="flex items-center gap-2">
                  {renderModeSwitcher(overviewPriorityMode, setOverviewPriorityMode, [
                    { id: '2d', label: '🍩 2D' },
                    { id: 'pie_pct', label: '🥧 Pie %' },
                    { id: 'area', label: '📈 Area' },
                    { id: '3d', label: '🧊 3D' },
                  ])}
                  <select
                    value={currentPriorityProject}
                    onChange={(e) => setCurrentPriorityProject(e.target.value)}
                    className="text-xs font-semibold bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 outline-none"
                  >
                    <option value="All">All Projects</option>
                    {(DATA.projects || []).map((p: any) => (
                      <option key={p.project_name} value={p.project_name}>{p.project_name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="h-[290px] relative w-full">
                <canvas ref={chartPriorityPieRef}></canvas>
              </div>
            </div>

            {/* Task Type Bar */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  Tasks by Type
                  <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{totalTasks} tasks</span>
                </h3>
              </div>
              <div className="h-[290px] relative w-full">
                <canvas ref={chartTaskTypeBarRef}></canvas>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: EMPLOYEES ================= */}
      {activeTab === 'employee' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Employee KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Team Completion Rate', val: `${teamCompletionRate}%`, sub: 'high delivery efficiency' },
              { label: 'Avg Cycle Time', val: `${avgCycleTime} days`, sub: 'assigned to completed' },
              { label: 'Top Contributor', val: topContributor?.employee_name || '—', sub: `${topContributor?.tasks_completed || 0} tasks delivered` },
              { label: 'Avg Attendance', val: `${avgAttendance}%`, sub: 'across active roster' },
            ].map((kpi, i) => (
              <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-indigo-500" />
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{kpi.label}</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1 truncate">{kpi.val}</div>
                <div className="text-xs text-slate-500 mt-1 font-medium">{kpi.sub}</div>
              </div>
            ))}
          </div>

          {/* Top Contributors Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
              Completed vs Assigned — Top 10 Contributors
              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">real data</span>
            </h3>
            <div className="h-[300px] relative w-full">
              <canvas ref={chartEmpBarRef}></canvas>
            </div>
          </div>

          {/* Employee Selector & Individual Detail Section */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Individual Employee Performance</h3>
                <p className="text-xs text-slate-500">Inspect 3D performance metrics and exact task breakdowns per person</p>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs font-bold text-slate-600">Select Employee:</label>
                <select
                  value={selectedEmpName}
                  onChange={(e) => setSelectedEmpName(e.target.value)}
                  className="text-xs font-semibold bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 outline-none shadow-sm min-w-[240px]"
                >
                  <option value="">— Choose an employee —</option>
                  {(DATA.employees || []).map((e: any) => (
                    <option key={e.employee_name} value={e.employee_name}>
                      {e.employee_name} — {e.department}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!selectedEmpName ? (
              <div className="flex flex-col items-center justify-center py-16 text-center text-slate-400 space-y-3">
                <div className="text-5xl">📊</div>
                <div className="text-sm font-bold text-slate-600">No Employee Selected</div>
                <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                  Use the dropdown selector above to see deep 3D performance metrics, task breakdown, reworks, and attendance details.
                </p>
              </div>
            ) : (
              <div className="mt-6 space-y-6 animate-in fade-in duration-300">
                {/* Employee Header and KPI Chips */}
                <div>
                  <div className="text-lg font-extrabold text-slate-900 mb-3 flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold">
                      {selectedEmpName.substring(0, 2).toUpperCase()}
                    </span>
                    {selectedEmpObj?.employee_name} · <span className="text-slate-500 font-medium text-sm">{selectedEmpObj?.department} ({selectedEmpObj?.designation})</span>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    {[
                      { l: 'Assigned', v: selectedEmpObj?.tasks_assigned, c: '#3b82f6' },
                      { l: 'Completed', v: selectedEmpObj?.tasks_completed, c: '#10b981' },
                      { l: 'Overdue', v: selectedEmpObj?.tasks_overdue, c: '#ef4444' },
                      { l: 'Reworks', v: selectedEmpObj?.reworks, c: '#f59e0b' },
                      { l: 'Completion', v: `${selectedEmpObj?.['completion_rate_%']}%`, c: '#10b981' },
                      { l: 'Attendance', v: `${selectedEmpObj?.['attendance_%']}%`, c: '#6366f1' },
                    ].map((kpi, idx) => (
                      <div key={idx} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-full px-3.5 py-1.5 shadow-xs">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: kpi.c }} />
                        <span className="text-[11px] font-semibold text-slate-500">{kpi.l}</span>
                        <span className="text-xs font-bold font-mono" style={{ color: kpi.c }}>{kpi.v}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Individual 3D Radar Bar + 2D Pie */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  <div className="bg-slate-50/50 rounded-xl border border-slate-200 p-4">
                    <h4 className="text-xs font-bold text-slate-700 mb-3 flex items-center gap-1.5">
                      Performance Metrics <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">3D View</span>
                    </h4>
                    <div className="h-[280px] relative w-full">
                      <canvas ref={chartEmpDetailRadarRef}></canvas>
                    </div>
                  </div>

                  <div className="bg-slate-50/50 rounded-xl border border-slate-200 p-4">
                    <h4 className="text-xs font-bold text-slate-700 mb-3 flex items-center gap-1.5">
                      Task Breakdown <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">2D Pie</span>
                    </h4>
                    <div className="h-[280px] relative w-full">
                      <canvas ref={chartEmpDetailPieRef}></canvas>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 3: PROJECTS ================= */}
      {activeTab === 'project' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Project Picker Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900">Project Drill-Down</h2>
              <p className="text-xs text-slate-500">Inspect module workloads, contributors, and completion SLA schedules</p>
            </div>
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-slate-600">Select Project:</label>
              <select
                value={selectedProjectName}
                onChange={(e) => setSelectedProjectName(e.target.value)}
                className="text-xs font-bold bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 outline-none shadow-sm min-w-[200px]"
              >
                {(DATA.projects || []).map((p: any) => (
                  <option key={p.project_name} value={p.project_name}>{p.project_name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Project KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Total Tasks', val: activeProj.total_tasks, sub: 'scoped volume' },
              { label: 'Project Progress', val: `${activeProj['progress_%']}%`, sub: `${activeProj.completed} of ${activeProj.total_tasks} completed` },
              { label: 'Active Contributors', val: activeProj.contributors, sub: 'active developers' },
              { label: 'Overdue Tasks', val: activeProj.overdue, sub: 'past milestone SLA' },
            ].map((kpi, i) => (
              <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500" />
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{kpi.label}</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{kpi.val}</div>
                <div className="text-xs text-slate-500 mt-1 font-medium">{kpi.sub}</div>
              </div>
            ))}
          </div>

          {/* Status Donut + Modules Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-bold text-slate-900">Status Breakdown</h3>
                {renderModeSwitcher(projDonutMode, setProjDonutMode, [
                  { id: '2d', label: '🍩 2D' },
                  { id: 'pie_pct', label: '🥧 Pie %' },
                  { id: '3d', label: '🧊 3D Donut' },
                ])}
              </div>
              <div className="h-[290px] relative w-full">
                <canvas ref={chartProjStatusRef}></canvas>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <h3 className="text-sm font-bold text-slate-900 mb-4">Top Modules by Task Volume</h3>
              <div className="h-[290px] relative w-full">
                <canvas ref={chartProjModulesRef}></canvas>
              </div>
            </div>
          </div>

          {/* Contributors on Selected Project */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-4">Contributors on {selectedProjectName}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase tracking-wider font-bold">
                    <th className="py-2.5 px-3">Employee</th>
                    <th className="py-2.5 px-3">Tasks Assigned</th>
                    <th className="py-2.5 px-3">Completed</th>
                    <th className="py-2.5 px-3">Completion Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeProjContribs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        No named contributors logged for this project.
                      </td>
                    </tr>
                  ) : (
                    activeProjContribs.map((c: any, i: number) => {
                      const rate = (c.completed / (c.total || 1) * 100).toFixed(0);
                      const color = Number(rate) >= 90 ? '#10b981' : Number(rate) >= 75 ? '#f59e0b' : '#ef4444';
                      return (
                        <tr key={i} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-slate-800">{c.assignee_name}</td>
                          <td className="py-2.5 px-3 font-mono font-medium">{c.total}</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{c.completed}</td>
                          <td className="py-2.5 px-3 min-w-[140px]">
                            <div className="flex items-center gap-3">
                              <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full rounded-full transition-all" style={{ width: `${rate}%`, backgroundColor: color }}></div>
                              </div>
                              <span className="font-mono font-bold text-slate-700 w-10 text-right">{rate}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 4: DEEP ANALYSIS ================= */}
      {activeTab === 'analysis' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Deep Analysis KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Lowest Rework Rate', val: bestQualityEmp?.employee_name || '—', sub: `${(bestQualityEmp ? (bestQualityEmp.reworks / bestQualityEmp.tasks_assigned * 100).toFixed(1) : 0)}% tasks reworked` },
              { label: 'Heaviest Workload', val: busiestEmp?.employee_name || '—', sub: `${busiestEmp?.tasks_assigned || 0} tasks assigned` },
              { label: 'Highest Overdue Ratio', val: riskiestProject?.project_name || '—', sub: `${(riskiestProject ? (riskiestProject.overdue / riskiestProject.total_tasks * 100).toFixed(0) : 0)}% tasks overdue` },
              { label: 'Total Reworks Logged', val: totalReworksLogged, sub: `across ${DATA.employees?.length} employees` },
            ].map((kpi, i) => (
              <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 to-indigo-500" />
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{kpi.label}</div>
                <div className="text-xl font-extrabold text-slate-900 mt-1 truncate">{kpi.val}</div>
                <div className="text-xs text-slate-500 mt-1 font-medium">{kpi.sub}</div>
              </div>
            ))}
          </div>

          {/* Heatmap & Radar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Heatmap */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
                  Employee × Project Completion Heatmap
                  <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">Darker = Higher %</span>
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-200 mt-3 max-h-[340px]">
                  <table className="w-full text-xs border-collapse">
                    <thead className="sticky top-0 bg-slate-50 z-10">
                      <tr className="border-b border-slate-200 text-slate-600 font-bold">
                        <th className="p-2 text-left bg-slate-50 sticky left-0 z-20 border-r border-slate-200">Employee</th>
                        {projNamesList.map((pn: string) => (
                          <th key={pn} className="p-2 text-center whitespace-nowrap">{pn}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {empNamesInMatrix.map((empName: string) => (
                        <tr key={empName} className="hover:bg-slate-50">
                          <td className="p-2 font-semibold text-slate-800 bg-white sticky left-0 z-10 border-r border-slate-200 whitespace-nowrap">
                            {empName}
                          </td>
                          {projNamesList.map((pn: string) => {
                            const rec = DATA.empProj?.find((r: any) => r.assignee_name === empName && r.project_name === pn);
                            if (!rec) return <td key={pn} className="p-2 text-center text-slate-300">·</td>;
                            const rate = rec.total ? (rec.completed / rec.total * 100) : 0;
                            return (
                              <td key={pn} className="p-1 text-center">
                                <span
                                  className="inline-block px-2 py-1 rounded font-mono font-bold text-[11px] text-white shadow-xs"
                                  style={{ backgroundColor: heatColor(rate) }}
                                >
                                  {rate.toFixed(0)}%
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium mt-3">
                <span>Low</span>
                <span className="w-4 h-3 rounded bg-red-100 inline-block" />
                <span className="w-4 h-3 rounded bg-amber-100 inline-block" />
                <span className="w-4 h-3 rounded bg-emerald-200 inline-block" />
                <span className="w-4 h-3 rounded bg-emerald-500 inline-block" />
                <span>High · blank = not assigned</span>
              </div>
            </div>

            {/* Radar */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <h3 className="text-sm font-bold text-slate-900 mb-2 flex items-center gap-2">
                Top 6 Contributors — Multi-Metric Radar
                <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">Normalized 0–100</span>
              </h3>
              <div className="h-[340px] relative w-full">
                <canvas ref={chartRadarRef}></canvas>
              </div>
            </div>
          </div>

          {/* Row 2: Stacked Area + Department Load */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Task Status by Project — Area Comparison</h3>
              <div className="h-[260px] relative w-full">
                <canvas ref={chartStackedAreaRef}></canvas>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Department Load — Stacked Volume + Completion %</h3>
              <div className="h-[260px] relative w-full">
                <canvas ref={chartDeptStackedLineRef}></canvas>
              </div>
            </div>
          </div>

          {/* Row 3: Assigned Tasks vs Progress % + Rework Pareto */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Assigned Tasks (Bar) vs Progress % (Line)</h3>
              <div className="h-[260px] relative w-full">
                <canvas ref={chartProjColumnLineRef}></canvas>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Rework Pareto — Quality Concentrations</h3>
              <div className="h-[260px] relative w-full">
                <canvas ref={chartParetoRef}></canvas>
              </div>
            </div>
          </div>

          {/* Row 4: Polar Area Designation */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Task Mix by Designation</h3>
            <div className="h-[280px] relative w-full max-w-md mx-auto">
              <canvas ref={chartDesignationPolarRef}></canvas>
            </div>
          </div>

          {/* Row 5: Overall Task Pipeline Funnel + Dept Rollup */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Overall Task Pipeline</h3>
              <div className="flex flex-col gap-2.5 items-center py-4">
                {funnelSteps.map((step, idx) => {
                  const widthPct = 35 + (step.val / maxFunnelVal) * 65;
                  return (
                    <div
                      key={idx}
                      className="h-10 rounded-lg flex items-center justify-between px-4 text-white text-xs font-bold shadow-xs transition-all hover:scale-[1.01]"
                      style={{ width: `${widthPct}%`, backgroundColor: step.color }}
                    >
                      <span>{step.label}</span>
                      <span className="font-mono text-sm font-extrabold">{step.val}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Department Rollup</h3>
              <div className="h-[280px] relative w-full">
                <canvas ref={chartDeptBarRef}></canvas>
              </div>
            </div>
          </div>

          {/* Delivery Leaderboard */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
              Delivery Leaderboard
              <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">Ranked by completion rate (min. 5 tasks)</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Top Performers */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-emerald-600 flex items-center gap-1.5">
                  <span>🏆</span> Top Performers
                </div>
                {topPerformers.map((e: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between p-2.5 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/80 transition-all">
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-indigo-50 text-indigo-700 flex items-center justify-center text-xs font-extrabold">
                        {medalIcons[idx] || (idx + 1)}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">{e.employee_name}</span>
                    </div>
                    <div className="text-xs font-mono">
                      <span className="font-bold text-emerald-600">{e['completion_rate_%']}%</span>
                      <span className="text-slate-400 ml-1.5">({e.tasks_completed}/{e.tasks_assigned})</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Needs Attention */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-red-600 flex items-center gap-1.5">
                  <span>⚠️</span> Needs Attention
                </div>
                {bottomPerformers.map((e: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between p-2.5 bg-red-50/40 hover:bg-red-50 rounded-xl border border-red-100 transition-all">
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-red-100 text-red-700 flex items-center justify-center text-xs font-extrabold">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">{e.employee_name}</span>
                    </div>
                    <div className="text-xs font-mono">
                      <span className="font-bold text-red-600">{e['completion_rate_%']}%</span>
                      <span className="text-slate-400 ml-1.5">({e.tasks_completed}/{e.tasks_assigned})</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
