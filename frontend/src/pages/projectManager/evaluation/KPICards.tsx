import { useEffect, useState } from 'react';
import { Target, CheckCircle, Clock, AlertTriangle, Users, Activity } from 'lucide-react';

const AnimatedCounter = ({ value, suffix = '' }: { value: number, suffix?: string }) => {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let start = 0;
    const end = value || 0;
    if (end === 0) { setCount(0); return; }
    
    const duration = 1000;
    const frameRate = 16;
    const totalFrames = Math.round(duration / frameRate);
    const increment = end / totalFrames;
    
    const timer = setInterval(() => {
      start += increment;
      if (start >= end) {
        setCount(end);
        clearInterval(timer);
      } else {
        setCount(Math.floor(start));
      }
    }, frameRate);
    
    return () => clearInterval(timer);
  }, [value]);

  return <span>{count}{suffix}</span>;
};

interface EvaluationKPICardsProps {
  totalEmployees: number;
  totalProjects: number;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  yetToStartTasks: number;
  overdueTasks: number;
}

export const EvaluationKPICards = ({ 
  totalEmployees, 
  totalProjects,
  totalTasks, 
  completedTasks,
  inProgressTasks,
  yetToStartTasks,
  overdueTasks
}: EvaluationKPICardsProps) => {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-4 animate-in fade-in slide-in-from-bottom-4 duration-700">
      
      {/* 1. Total Employees */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] flex flex-col justify-between hover:shadow-lg transition-shadow duration-300 group">
        <div className="flex justify-between items-start mb-2">
          <div className="p-2 bg-indigo-50 dark:bg-indigo-950/40 rounded-lg group-hover:bg-indigo-600 transition-colors duration-300">
            <Users size={16} className="text-indigo-600 dark:text-indigo-400 group-hover:text-white transition-colors duration-300" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight"><AnimatedCounter value={totalEmployees} /></h3>
          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">Total Employees</p>
        </div>
      </div>

      {/* 2. Total Projects */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] flex flex-col justify-between hover:shadow-lg transition-shadow duration-300 group">
        <div className="flex justify-between items-start mb-2">
          <div className="p-2 bg-purple-50 dark:bg-purple-950/40 rounded-lg group-hover:bg-purple-600 transition-colors duration-300">
            <Target size={16} className="text-purple-600 dark:text-purple-400 group-hover:text-white transition-colors duration-300" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight"><AnimatedCounter value={totalProjects} /></h3>
          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">Total Projects</p>
        </div>
      </div>

      {/* 3. Total Tasks */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] flex flex-col justify-between hover:shadow-lg transition-shadow duration-300 group">
        <div className="flex justify-between items-start mb-2">
          <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg group-hover:bg-slate-600 transition-colors duration-300">
            <Activity size={16} className="text-slate-600 dark:text-slate-400 group-hover:text-white transition-colors duration-300" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight"><AnimatedCounter value={totalTasks} /></h3>
          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">Total Tasks</p>
        </div>
      </div>

      {/* 4. Completed Tasks */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] flex flex-col justify-between hover:shadow-lg transition-shadow duration-300 group">
        <div className="flex justify-between items-start mb-2">
          <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg group-hover:bg-emerald-600 transition-colors duration-300">
            <CheckCircle size={16} className="text-emerald-600 dark:text-emerald-400 group-hover:text-white transition-colors duration-300" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight"><AnimatedCounter value={completedTasks} /></h3>
          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">Completed</p>
        </div>
      </div>

      {/* 5. In Progress */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] flex flex-col justify-between hover:shadow-lg transition-shadow duration-300 group">
        <div className="flex justify-between items-start mb-2">
          <div className="p-2 bg-blue-50 dark:bg-blue-950/40 rounded-lg group-hover:bg-blue-600 transition-colors duration-300">
            <Activity size={16} className="text-blue-600 dark:text-blue-400 group-hover:text-white transition-colors duration-300" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight"><AnimatedCounter value={inProgressTasks} /></h3>
          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">In Progress</p>
        </div>
      </div>

      {/* 6. Yet to Start */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] flex flex-col justify-between hover:shadow-lg transition-shadow duration-300 group">
        <div className="flex justify-between items-start mb-2">
          <div className="p-2 bg-yellow-50 dark:bg-yellow-950/40 rounded-lg group-hover:bg-yellow-500 transition-colors duration-300">
            <Clock size={16} className="text-yellow-600 dark:text-yellow-400 group-hover:text-white transition-colors duration-300" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight"><AnimatedCounter value={yetToStartTasks} /></h3>
          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">Yet to Start</p>
        </div>
      </div>

      {/* 7. Overdue Tasks */}
      <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] flex flex-col justify-between hover:shadow-lg transition-shadow duration-300 group">
        <div className="flex justify-between items-start mb-2">
          <div className="p-2 bg-red-50 dark:bg-red-950/40 rounded-lg group-hover:bg-red-600 transition-colors duration-300">
            <AlertTriangle size={16} className="text-red-600 dark:text-red-400 group-hover:text-white transition-colors duration-300" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight"><AnimatedCounter value={overdueTasks} /></h3>
          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">Overdue</p>
        </div>
      </div>

    </div>
  );
};
