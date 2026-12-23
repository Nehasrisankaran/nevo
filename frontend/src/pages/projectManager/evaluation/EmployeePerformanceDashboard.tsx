import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectManagerService } from '../../../services/projectManagerService';
import type { EmployeeEvaluationStats } from './types';
import { toast } from '../../../stores/notificationStore';

import { OrganizationView } from './OrganizationView';
import { IndividualView } from './IndividualView';
import { IndividualSelectionView } from './IndividualSelectionView';
import { Building2, Users } from 'lucide-react';

export default function EmployeePerformanceDashboard() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'organization' | 'individual'>('organization');
  const [selectedEmp, setSelectedEmp] = useState<EmployeeEvaluationStats | null>(null);
  const [stats, setStats] = useState<Record<string, EmployeeEvaluationStats>>({});
  const [deptStats, setDeptStats] = useState<Record<string, any>>({});
  const [timeframe, setTimeframe] = useState('all');

  const { data: evalRes, isLoading: loadingEval } = useQuery({
    queryKey: ['pmEmployeeEvaluations'],
    queryFn: () => projectManagerService.getEmployeeEvaluations().then(res => res.data),
  });

  // Calculate stats when data arrives
  useEffect(() => {
    if (evalRes?.employees) {
      const computedStats = evalRes.employees;
      
      // Group by department for Organization View
      const computedDept: Record<string, any> = {};
      Object.values(computedStats).forEach((emp: any) => {
        const deptName = emp.department || 'Department Not Assigned';
        if (!computedDept[deptName]) {
          computedDept[deptName] = {
            name: deptName,
            totalEmployees: 0,
            totalTasks: 0,
            completedTasks: 0,
            inProgressTasks: 0,
            yetToStartTasks: 0,
            overdueTasks: 0,
            completionRate: 0,
            onTimeDelivery: 0,
            employees: []
          };
        }
        const d = computedDept[deptName];
        d.totalEmployees++;
        d.totalTasks += emp.totalTasks || 0;
        d.completedTasks += emp.completedTasks || 0;
        d.inProgressTasks += emp.inProgressTasks || 0;
        d.yetToStartTasks += emp.yetToStartTasks || 0;
        d.overdueTasks += emp.overdueTasks || 0;
        d.employees.push(emp);
      });

      Object.values(computedDept).forEach(d => {
        d.completionRate = d.totalTasks > 0 ? Math.round((d.completedTasks / d.totalTasks) * 100) : 0;
        const onTimeD = d.completedTasks + d.inProgressTasks + d.yetToStartTasks;
        d.onTimeDelivery = d.totalTasks > 0 ? Math.round((onTimeD / d.totalTasks) * 100) : 0;
      });

      setStats(computedStats);
      setDeptStats(computedDept);
      
      // If currently viewing an employee, update their stats
      if (selectedEmp && computedStats[selectedEmp.name]) {
        setSelectedEmp(computedStats[selectedEmp.name]);
      }
    }
  }, [evalRes]);

  // Skills fetching for Individual View
  const { data: skillsRes, isLoading: loadingSkills } = useQuery({
    queryKey: ['pmEmployeeSkills', selectedEmp?.name],
    queryFn: () => {
      if (!selectedEmp) return Promise.resolve({ strengths: '', weaknesses: '' });
      return projectManagerService.getSkills(selectedEmp.name).then(res => res.data);
    },
    enabled: !!selectedEmp,
  });

  const generateMutation = useMutation({
    mutationFn: (empName: string) => projectManagerService.generateSkills(empName),
    onSuccess: (res) => {
      queryClient.setQueryData(['pmEmployeeSkills', selectedEmp?.name], res.data);
      toast.success('Skills generated with AI', 'AI Skills Generated');
    },
    onError: () => {
      toast.error('Failed to generate AI skills');
    }
  });

  const saveMutation = useMutation({
    mutationFn: (data: { employee_name: string; strengths: string; weaknesses: string }) =>
      projectManagerService.updateSkills(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pmEmployeeSkills', selectedEmp?.name] });
      toast.success('Skills saved successfully');
    },
    onError: () => {
      toast.error('Failed to save skills');
    }
  });

  const handleSaveSkills = (data: { strengths: string, weaknesses: string }) => {
    if (selectedEmp) {
      saveMutation.mutate({
        employee_name: selectedEmp.name,
        strengths: data.strengths,
        weaknesses: data.weaknesses
      });
    }
  };

  const isLoading = loadingEval;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Dashboard Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 bg-white dark:bg-[#131b2e] p-6 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)]">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
            Employee Performance
            <span className="px-3 py-1 bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60 text-xs font-bold rounded-full tracking-wider uppercase">Beta</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 font-medium">Measure performance. Track project delivery. Identify growth.</p>
        </div>
        
        <div className="flex items-center gap-3">
          <select 
            value={timeframe} 
            onChange={(e) => setTimeframe(e.target.value)}
            className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors cursor-pointer hover:bg-white dark:hover:bg-slate-800"
          >
            <option value="today" className="dark:bg-slate-900">Today (Active & Overdue)</option>
            <option value="week" className="dark:bg-slate-900">This Week</option>
            <option value="month" className="dark:bg-slate-900">This Month</option>
            <option value="all" className="dark:bg-slate-900">Overall (All Time)</option>
          </select>

          <div className="flex bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
            <button 
              onClick={() => { setActiveTab('organization'); setSelectedEmp(null); }}
              className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${activeTab === 'organization' ? 'bg-white dark:bg-[#131b2e] text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
            >
              <Building2 size={16} /> Organization
            </button>
            <button 
              onClick={() => setActiveTab('individual')}
              className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${activeTab === 'individual' ? 'bg-white dark:bg-[#131b2e] text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
            >
              <Users size={16} /> Individual
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="min-h-[600px]">
        {activeTab === 'organization' && (
          <OrganizationView 
            stats={stats}
            deptStats={deptStats} 
            isLoading={isLoading}
          />
        )}
        
        {activeTab === 'individual' && !selectedEmp && (
          <IndividualSelectionView 
            stats={stats}
            onSelectEmployee={setSelectedEmp}
          />
        )}

        {activeTab === 'individual' && selectedEmp && (
          <IndividualView 
            employee={selectedEmp}
            onBack={() => setSelectedEmp(null)}
            skillsRes={skillsRes}
            loadingSkills={loadingSkills}
            onGenerate={(name) => generateMutation.mutate(name)}
            isGenerating={generateMutation.isPending}
            onSaveSkills={handleSaveSkills}
            isSaving={saveMutation.isPending}
          />
        )}
      </div>

    </div>
  );
}
