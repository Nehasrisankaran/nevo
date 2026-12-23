import { useState, useMemo } from 'react';
import type { EmployeeEvaluationStats } from './types';
import { Search, User, Filter } from 'lucide-react';

interface IndividualSelectionViewProps {
  stats: Record<string, EmployeeEvaluationStats>;
  onSelectEmployee: (emp: EmployeeEvaluationStats) => void;
}

export const IndividualSelectionView = ({ stats, onSelectEmployee }: IndividualSelectionViewProps) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');

  const employees = Object.values(stats);

  const departments = useMemo(() => {
    const depts = new Set<string>();
    employees.forEach(e => depts.add(e.department));
    return ['All', ...Array.from(depts).sort()];
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    return employees.filter(emp => {
      const matchesSearch = emp.name.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesDept = departmentFilter === 'All' || emp.department === departmentFilter;
      return matchesSearch && matchesDept;
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [employees, searchTerm, departmentFilter]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-[#131b2e] p-5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Select Employee</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Choose an individual to view their detailed performance analysis.</p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Search by name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800 transition-all"
            />
          </div>
          <div className="relative w-full sm:w-48">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800 transition-all appearance-none"
            >
              {departments.map(d => (
                <option key={d} value={d} className="dark:bg-slate-900">{d}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Employee Grid */}
      {filteredEmployees.length === 0 ? (
        <div className="bg-white dark:bg-[#131b2e] rounded-2xl p-12 border border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center text-slate-400">
          <User size={48} className="mb-4 text-slate-200 dark:text-slate-700" />
          <p className="font-semibold text-slate-600 dark:text-slate-300">No employees found</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">Try adjusting your search or filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredEmployees.map(emp => (
            <button
              key={emp.name}
              onClick={() => onSelectEmployee(emp)}
              className="bg-white dark:bg-[#131b2e] p-5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] hover:shadow-lg hover:-translate-y-1 transition-all duration-300 text-left group flex flex-col h-full cursor-pointer"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                    {emp.name.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">{emp.name}</h3>
                    <p className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400 tracking-wider line-clamp-1">{emp.department}</p>
                  </div>
                </div>
              </div>

              <div className="mt-auto grid grid-cols-2 gap-2 pt-4 border-t border-slate-50 dark:border-slate-800">
                <div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">ASSIGNED</p>
                  <p className="font-bold text-slate-800 dark:text-white">{emp.totalTasks}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">COMPLETED</p>
                  <p className="font-bold text-slate-800 dark:text-white">{emp.completedTasks}</p>
                </div>
                <div className="col-span-2 mt-2">
                  <div className="flex justify-between items-center mb-1">
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">COMPLETION RATE</p>
                    <p className="text-[10px] font-bold text-slate-700 dark:text-slate-300">{emp.completionRate}%</p>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${emp.completionRate >= 80 ? 'bg-emerald-500' : emp.completionRate >= 50 ? 'bg-blue-500' : 'bg-amber-500'}`}
                      style={{ width: `${emp.completionRate}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

    </div>
  );
};
