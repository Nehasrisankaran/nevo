import {
  XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, Legend,
  PieChart, Pie, Cell, Tooltip, AreaChart, Area
} from 'recharts';
import type { EmployeeEvaluationStats, DepartmentStats } from './types';

export const PerformanceSnapshotDonut = ({ stats }: { stats: Record<string, EmployeeEvaluationStats> }) => {
  const statsSummary = { completed: 0, inProgress: 0, overdue: 0, yetToStart: 0 };

  Object.values(stats).forEach(emp => {
    statsSummary.completed += emp.completedTasks || 0;
    statsSummary.inProgress += emp.inProgressTasks || 0;
    statsSummary.overdue += emp.overdueTasks || 0;
    statsSummary.yetToStart += emp.yetToStartTasks || 0;
  });

  const totalTasks = statsSummary.completed + statsSummary.inProgress + statsSummary.overdue + statsSummary.yetToStart;
  const completedRatio = totalTasks > 0 ? (statsSummary.completed / totalTasks) : 0;
  
  const radius = 80;
  const stroke = 12;
  const normalizedRadius = radius - stroke * 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - completedRatio * circumference;

  return (
    <div className="flex flex-col items-center justify-center py-4">
      <div className="relative">
        <svg
          height={radius * 2}
          width={radius * 2}
          className="transform -rotate-90 relative z-10"
          style={{ filter: 'drop-shadow(0 4px 12px rgba(59,130,246,0.25))' }}
        >
        <defs>
          <linearGradient id="lightNeonGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>
        <circle
          className="stroke-slate-100 dark:stroke-slate-800"
          fill="transparent"
          strokeWidth={stroke}
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
        <circle
          stroke="url(#lightNeonGradient)"
          fill="transparent"
          strokeWidth={stroke}
          strokeDasharray={circumference + ' ' + circumference}
          style={{ strokeDashoffset, transition: 'stroke-dashoffset 1.5s ease-in-out' }}
          strokeLinecap="round"
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-20">
        <span className="text-3xl font-extrabold text-slate-800 dark:text-white tracking-tight">{statsSummary.completed}</span>
        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mt-0.5">Completed</span>
      </div>
      </div>

      {/* Stats legend row matching the image layout */}
      <div className="mt-8 flex justify-center gap-4 w-full flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-1 h-8 bg-[#10b981] rounded-full"></div>
          <div>
            <div className="text-lg font-bold text-slate-800 dark:text-white leading-none">{statsSummary.completed}</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Completed</div>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <div className="w-1 h-8 bg-[#3b82f6] rounded-full"></div>
          <div>
            <div className="text-lg font-bold text-slate-800 dark:text-white leading-none">{statsSummary.inProgress}</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">In Progress</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-1 h-8 bg-[#f59e0b] rounded-full"></div>
          <div>
            <div className="text-lg font-bold text-slate-800 dark:text-white leading-none">{statsSummary.yetToStart}</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Yet to Start</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-1 h-8 bg-[#ef4444] rounded-full"></div>
          <div>
            <div className="text-lg font-bold text-slate-800 dark:text-white leading-none">{statsSummary.overdue}</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Overdue</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ProjectPerformanceChart = ({ stats }: { stats: Record<string, EmployeeEvaluationStats> }) => {
  const projectStats = Object.values(stats).reduce((acc, emp) => {
    if (emp.project_history) {
      emp.project_history.forEach(p => {
        if (!acc[p.name]) {
          acc[p.name] = {
            name: p.name,
            totalTasks: 0,
            completedTasks: 0,
            inProgressTasks: 0,
            yetToStartTasks: 0,
            overdueTasks: 0
          };
        }
        acc[p.name].totalTasks += p.totalTasks;
        acc[p.name].completedTasks += p.completedTasks;
        acc[p.name].inProgressTasks += p.inProgressTasks;
        acc[p.name].yetToStartTasks += p.yetToStartTasks;
        acc[p.name].overdueTasks += p.overdueTasks;
      });
    }
    return acc;
  }, {} as Record<string, any>);

  const data = Object.values(projectStats).map(p => {
    const compRate = p.totalTasks > 0 ? Math.round((p.completedTasks / p.totalTasks) * 100) : 0;
    const onTimeT = p.completedTasks + p.inProgressTasks + p.yetToStartTasks;
    const onTimeRate = p.totalTasks > 0 ? Math.round((onTimeT / p.totalTasks) * 100) : 0;
    return { ...p, completionRate: compRate, onTimeDelivery: onTimeRate };
  }).sort((a, b) => b.totalTasks - a.totalTasks);

  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="colorCompletedLight" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.5}/>
              <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
            </linearGradient>
            <linearGradient id="colorInProgressLight" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.5}/>
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
          <RechartsTooltip 
            contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', color: '#334155', boxShadow: '0 4px 15px rgba(0,0,0,0.05)' }}
            itemStyle={{ color: '#334155', fontWeight: 500 }}
          />
          <Legend wrapperStyle={{ fontSize: '12px', color: '#475569' }} />
          <Area type="monotone" dataKey="completedTasks" name="Completed Tasks" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorCompletedLight)" />
          <Area type="monotone" dataKey="inProgressTasks" name="In Progress Tasks" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorInProgressLight)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const DepartmentInsightsChart = ({ deptStats }: { deptStats: Record<string, DepartmentStats> }) => {
  const data = Object.values(deptStats)
    .sort((a, b) => b.totalTasks - a.totalTasks)
    .map(d => ({
      name: d.name,
      value: d.totalTasks
    }));

  const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6', '#f43f5e', '#6366f1'];

  return (
    <div className="h-[300px] w-full relative">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={65}
            outerRadius={95}
            paddingAngle={3}
            dataKey="value"
            animationDuration={1500}
            stroke="none"
          >
            {data.map((_, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip 
             contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', color: '#334155', boxShadow: '0 4px 15px rgba(0,0,0,0.05)' }}
             itemStyle={{ color: '#334155', fontWeight: 600 }}
          />
          <Legend 
            verticalAlign="bottom" 
            height={36}
            iconType="circle"
            wrapperStyle={{ fontSize: '11px', color: '#475569' }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};

export const IndividualRadarChart = ({ stats }: { stats: EmployeeEvaluationStats }) => {
  const productivity = Math.min(100, (stats.completedTasks / Math.max(1, stats.totalTasks)) * 100);
  const reliability = Math.min(100, 100 - ((stats.overdueTasks / Math.max(1, stats.totalTasks)) * 100));
  const efficiency = stats.totalTasks > 5 ? 85 : 60;
  const quality = 90;

  const data = [
    { subject: 'Task Completion', A: productivity, fullMark: 100 },
    { subject: 'Timeliness', A: reliability, fullMark: 100 },
    { subject: 'Efficiency', A: efficiency, fullMark: 100 },
    { subject: 'Quality', A: quality, fullMark: 100 },
    { subject: 'Workload Volume', A: Math.min(100, stats.workload * 10), fullMark: 100 },
  ];

  return (
    <ResponsiveContainer width="100%" height={300}>
      <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
        <PolarGrid stroke="#e2e8f0" />
        <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 11 }} />
        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
        <Radar name="Employee" dataKey="A" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.5} animationDuration={1000} />
        <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)' }} />
      </RadarChart>
    </ResponsiveContainer>
  );
};
