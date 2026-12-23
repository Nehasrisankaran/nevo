import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../stores/authStore';
import { departmentService } from '../../services/departmentService';
import { ArrowLeft, Building2, Edit2, Users, FolderKanban, Activity, BarChart3, AlertTriangle, Clock, CheckCircle2, AlertCircle } from 'lucide-react';
import { Spinner, Button } from '../../components/ui';
import DepartmentModal from './DepartmentModal';

export default function DepartmentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  useAuthStore();
  const [activeTab, setActiveTab] = useState<'overview' | 'people' | 'projects' | 'workload' | 'activity'>('overview');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const { data: deptRes, isLoading: loadingDept } = useQuery({
    queryKey: ['department', id],
    queryFn: () => departmentService.getDepartment(id!).then(res => res.data),
    enabled: !!id
  });

  const { data: deptEmpsRes, isLoading: loadingEmps } = useQuery({
    queryKey: ['departmentEmployees', id],
    queryFn: () => departmentService.getDepartmentEmployees(id!).then(res => res.data),
    enabled: !!id
  });

  const { data: deptProjectsRes, isLoading: loadingProjects } = useQuery({
    queryKey: ['departmentProjects', id],
    queryFn: () => departmentService.getDepartmentProjects(id!).then(res => res.data),
    enabled: !!id
  });

  const { data: deptWorkloadRes, isLoading: loadingWorkload } = useQuery({
    queryKey: ['departmentWorkload', id],
    queryFn: () => departmentService.getDepartmentWorkload(id!).then(res => res.data),
    enabled: !!id && activeTab === 'workload'
  });

  const { data: deptActivityRes, isLoading: loadingActivity } = useQuery({
    queryKey: ['departmentActivity', id],
    queryFn: () => departmentService.getDepartmentActivity(id!).then(res => res.data),
    enabled: !!id && activeTab === 'activity'
  });

  const isLoading = loadingDept || loadingEmps || loadingProjects;
  const dept = deptRes;
  const employees = Array.isArray(deptEmpsRes) ? deptEmpsRes : [];
  const projects = Array.isArray(deptProjectsRes) ? deptProjectsRes : [];

  if (isLoading) {
    return <div className="flex justify-center py-20"><Spinner className="w-8 h-8" /></div>;
  }

  if (!dept) {
    return (
      <div className="w-full px-8 py-8 space-y-6">
        <button onClick={() => navigate('/departments')} className="flex items-center gap-2 text-slate-500 hover:text-slate-900 transition-colors">
          <ArrowLeft size={16} />
          <span className="text-sm font-semibold">Back to Departments</span>
        </button>
        <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center shadow-xs">
          <AlertTriangle size={48} className="mx-auto text-amber-500 mb-4" />
          <h3 className="text-lg font-bold text-slate-800 mb-1">Department not found</h3>
          <p className="text-sm text-slate-500">The department you are looking for does not exist or you don't have access.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-8 py-8 space-y-6">
      <button onClick={() => navigate('/departments')} className="flex items-center gap-2 text-slate-500 hover:text-slate-900 transition-colors">
        <ArrowLeft size={16} />
        <span className="text-sm font-semibold">Departments</span>
      </button>

      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-50 rounded-bl-full -mr-10 -mt-10 opacity-50 pointer-events-none"></div>
        
        <div className="flex justify-between items-start relative z-10">
          <div className="flex gap-4">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
              <Building2 size={32} />
            </div>
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{dept.name}</h1>
                {dept.code && <span className="text-xs font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded uppercase">{dept.code}</span>}
                {dept.status === 'active' ? (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded uppercase tracking-wider">Active</span>
                ) : (
                  <span className="text-[10px] font-bold text-slate-600 bg-slate-200 px-2 py-0.5 rounded uppercase tracking-wider">Inactive</span>
                )}
              </div>
              <p className="text-slate-500 text-sm max-w-2xl">{dept.description || 'No description provided.'}</p>
            </div>
          </div>
          
          <Button variant="secondary" className="flex items-center gap-2" onClick={() => setIsEditModalOpen(true)}>
            <Edit2 size={14} />
            <span>Edit Department</span>
          </Button>
        </div>

        <div className="mt-8 flex items-center gap-12 border-t border-slate-100 pt-6">
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-1">Department Head</p>
            <div className="flex items-center gap-2">
              {dept.head ? (
                <>
                  <div className="w-6 h-6 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center text-[10px] font-bold">
                    {dept.head.name.charAt(0)}
                  </div>
                  <span className="text-sm font-semibold text-slate-800">{dept.head.name}</span>
                </>
              ) : (
                <span className="text-sm font-medium text-slate-500 italic">Not Assigned</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-8 pl-12 border-l border-slate-100">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                <Users size={16} />
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900">{dept.employee_count || 0}</p>
                <p className="text-[10px] uppercase font-bold text-slate-400">Employees</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                <FolderKanban size={16} />
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900">{dept.active_project_count || 0}</p>
                <p className="text-[10px] uppercase font-bold text-slate-400">Projects</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
                <Activity size={16} />
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900">{dept.utilization || 0}%</p>
                <p className="text-[10px] uppercase font-bold text-slate-400">Utilization</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        {[
          { id: 'overview', label: 'Overview', icon: <BarChart3 size={16} /> },
          { id: 'people', label: 'People', icon: <Users size={16} /> },
          { id: 'projects', label: 'Projects', icon: <FolderKanban size={16} /> },
          { id: 'workload', label: 'Workload', icon: <Activity size={16} /> },
          { id: 'activity', label: 'Activity', icon: <Activity size={16} /> },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold transition-colors border-b-2 ${
              activeTab === tab.id
                ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="space-y-6">
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-in fade-in duration-500">
            <div className="col-span-full lg:col-span-2 space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
                <h3 className="text-base font-bold text-slate-900 mb-4">Department Performance</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Completed</p>
                    <p className="text-2xl font-bold text-emerald-600">{dept.completed_project_count || 0}</p>
                    <p className="text-[10px] text-slate-400 mt-1">Projects delivered</p>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Active</p>
                    <p className="text-2xl font-bold text-indigo-600">{dept.active_project_count || 0}</p>
                    <p className="text-[10px] text-slate-400 mt-1">Projects running</p>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Pending</p>
                    <p className="text-2xl font-bold text-slate-800">{dept.pending_tasks || 0}</p>
                    <p className="text-[10px] text-slate-400 mt-1">Total tasks assigned</p>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Overdue</p>
                    <p className="text-2xl font-bold text-red-600">{dept.overdue_tasks || 0}</p>
                    <p className="text-[10px] text-slate-400 mt-1">Tasks requiring attention</p>
                  </div>
                </div>
              </div>
              
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
                <h3 className="text-base font-bold text-slate-900 mb-4">Workload Distribution</h3>
                <div className="h-48 flex items-center justify-center border-2 border-dashed border-slate-100 rounded-xl text-slate-400 text-sm font-medium">
                  Workload chart visualization (Requires real-time task capacity API)
                </div>
              </div>
            </div>
            
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
                <h3 className="text-base font-bold text-slate-900 mb-4">Top Active Projects</h3>
                <div className="space-y-4">
                  {dept.active_project_count > 0 ? (
                    <div className="text-center text-sm text-slate-500 italic py-4">Click Projects tab for details.</div>
                  ) : (
                    <div className="text-center text-sm text-slate-500 italic py-8">No active projects.</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'people' && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden animate-in fade-in duration-500">
            {isLoading ? (
              <div className="flex justify-center py-20"><Spinner className="w-8 h-8" /></div>
            ) : !employees || employees.length === 0 ? (
              <div className="p-16 text-center">
                <Users size={48} className="mx-auto text-slate-300 mb-4" />
                <h3 className="text-lg font-bold text-slate-800 mb-1">No employees assigned</h3>
                <p className="text-sm text-slate-500 mb-4">There are no employees currently in this department.</p>
                <Button onClick={() => navigate('/people/new')}>Add Employee</Button>
              </div>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-500 font-medium text-xs uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-6">Employee</th>
                    <th className="py-3 px-6">Job Title</th>
                    <th className="py-3 px-6">Manager</th>
                    <th className="py-3 px-6">Active Projects</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {employees.map((emp: any) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors cursor-pointer" onClick={() => navigate(`/people/${emp.id}`)}>
                      <td className="py-3 px-6">
                        <div className="flex items-center gap-3">
                          {emp.avatar_url ? (
                            <img src={emp.avatar_url} alt={emp.full_name} className="w-8 h-8 rounded-full object-cover" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-xs">
                              {emp.full_name?.charAt(0) || '?'}
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-slate-900">{emp.full_name}</p>
                            <p className="text-xs text-slate-500">{emp.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-6">{emp.designation || 'Not specified'}</td>
                      <td className="py-3 px-6">
                        {emp.manager_name ? (
                          <div className="flex items-center gap-2 text-xs font-semibold">
                            <div className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">{emp.manager_name.charAt(0)}</div>
                            {emp.manager_name}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">None</span>
                        )}
                      </td>
                      <td className="py-3 px-6">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-50 text-indigo-700 font-bold text-xs">
                          {emp.active_projects_count || 0}
                        </span>
                      </td>
                      <td className="py-3 px-6 text-right">
                        <button className="text-xs font-bold text-indigo-600 hover:text-indigo-800">View Profile</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'projects' && (
          <div className="animate-in fade-in duration-500">
            {isLoading ? (
              <div className="flex justify-center py-20"><Spinner className="w-8 h-8" /></div>
            ) : !projects || projects.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center shadow-xs">
                <FolderKanban size={48} className="mx-auto text-slate-300 mb-4" />
                <h3 className="text-lg font-bold text-slate-800 mb-1">No active projects</h3>
                <p className="text-sm text-slate-500">This department is not currently involved in any projects.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {projects.map((proj: any) => (
                  <div key={proj.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col cursor-pointer hover:shadow-md transition-shadow" onClick={() => navigate(`/projects/${proj.id}`)}>
                    <div className="flex justify-between items-start mb-2">
                      <h4 className="font-bold text-slate-900 text-lg line-clamp-1">{proj.name}</h4>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700">
                        {proj.status}
                      </span>
                    </div>
                    
                    <div className="flex-1 space-y-4 mt-2">
                      <div>
                        <div className="flex justify-between text-xs font-semibold text-slate-500 mb-1">
                          <span>Progress</span>
                          <span>{proj.progress}%</span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                          <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${proj.progress}%` }}></div>
                        </div>
                      </div>
                      
                      <div className="flex justify-between items-center text-xs text-slate-600 font-medium">
                        <div className="flex items-center gap-1.5">
                          <FolderKanban size={14} className="text-slate-400" />
                          <span>{proj.task_count} Tasks</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Users size={14} className="text-slate-400" />
                          <span>{proj.department_involvement} Dept Members</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between items-end">
                      <div>
                        <p className="text-[10px] uppercase font-bold text-slate-400 mb-0.5">Manager</p>
                        <p className="text-sm font-semibold text-slate-800">{proj.manager || 'Unassigned'}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] uppercase font-bold text-slate-400 mb-0.5">Target</p>
                        <p className="text-sm font-semibold text-slate-800">
                          {proj.deadline ? new Date(proj.deadline).toLocaleDateString() : 'Not set'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'workload' && (
          <div className="space-y-6 animate-in fade-in duration-500">
            {loadingWorkload ? (
              <div className="flex justify-center py-20"><Spinner className="w-8 h-8" /></div>
            ) : !deptWorkloadRes ? (
              <div className="text-center py-10 text-slate-500">Could not load workload data.</div>
            ) : (
              <>
                {/* Capacity Overview */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Total Capacity</p>
                      <p className="text-2xl font-bold text-slate-900">{deptWorkloadRes.capacity_overview?.baseline_capacity_hours || 0} hrs</p>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
                      <Users size={20} />
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Assigned Work</p>
                      <p className="text-2xl font-bold text-indigo-600">{deptWorkloadRes.capacity_overview?.total_assigned_hours || 0} hrs</p>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600">
                      <FolderKanban size={20} />
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Utilization</p>
                      <p className="text-2xl font-bold text-emerald-600">{deptWorkloadRes.capacity_overview?.overall_utilization_percentage || 0}%</p>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                      <Activity size={20} />
                    </div>
                  </div>
                </div>

                {/* Individual Distribution */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
                  <h3 className="text-base font-bold text-slate-900 mb-6">Employee Workload</h3>
                  <div className="space-y-5">
                    {deptWorkloadRes.individual_distribution?.map((emp: any) => (
                      <div key={emp.employee_id} className="flex items-center gap-4">
                        {emp.avatar_url ? (
                          <img src={emp.avatar_url} alt={emp.name} className="w-10 h-10 rounded-full object-cover shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm shrink-0">
                            {emp.name?.charAt(0) || '?'}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-end mb-1">
                            <span className="font-bold text-slate-900 truncate">{emp.name}</span>
                            <span className="text-xs font-semibold text-slate-500">{emp.assigned_hours} / {emp.capacity} hrs ({emp.utilization_percentage}%)</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                            <div 
                              className={`h-full rounded-full transition-all ${
                                emp.utilization_percentage > 100 ? 'bg-red-500' :
                                emp.utilization_percentage > 80 ? 'bg-amber-500' :
                                'bg-emerald-500'
                              }`} 
                              style={{ width: `${Math.min(emp.utilization_percentage, 100)}%` }}
                            ></div>
                          </div>
                        </div>
                        <div className="w-24 text-right shrink-0">
                          <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-1 rounded-md">{emp.pending_tasks} tasks</span>
                        </div>
                      </div>
                    ))}
                    {(!deptWorkloadRes.individual_distribution || deptWorkloadRes.individual_distribution.length === 0) && (
                      <p className="text-sm text-slate-500 italic text-center py-4">No employee workload data available.</p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'activity' && (
          <div className="space-y-6 animate-in fade-in duration-500">
            {loadingActivity ? (
              <div className="flex justify-center py-20"><Spinner className="w-8 h-8" /></div>
            ) : !deptActivityRes ? (
              <div className="text-center py-10 text-slate-500">Could not load activity data.</div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Blockers & Recent Completions column */}
                <div className="lg:col-span-1 space-y-6">
                  {/* Blockers */}
                  <div className="bg-red-50 border border-red-100 rounded-2xl p-5 shadow-xs">
                    <div className="flex items-center gap-2 mb-4 text-red-700">
                      <AlertCircle size={18} />
                      <h3 className="text-sm font-bold uppercase tracking-wider">Active Blockers</h3>
                    </div>
                    {deptActivityRes.blockers?.length > 0 ? (
                      <div className="space-y-3">
                        {deptActivityRes.blockers.map((b: any) => (
                          <div key={b.task_id} className="bg-white/60 p-3 rounded-xl border border-red-100">
                            <p className="text-sm font-bold text-slate-900 mb-1">{b.title}</p>
                            <p className="text-xs text-red-600 mb-2">{b.project_name}</p>
                            <div className="flex flex-wrap gap-1">
                              {b.assignees?.map((a: string, i: number) => (
                                <span key={i} className="text-[10px] font-bold bg-white px-1.5 py-0.5 rounded text-slate-600">{a}</span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-red-600/70 italic">No active blockers.</p>
                    )}
                  </div>

                  {/* Completions */}
                  <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-5 shadow-xs">
                    <div className="flex items-center gap-2 mb-4 text-emerald-700">
                      <CheckCircle2 size={18} />
                      <h3 className="text-sm font-bold uppercase tracking-wider">Recent Completions</h3>
                    </div>
                    <div className="text-3xl font-bold text-emerald-700 mb-1">{deptActivityRes.recent_completions?.length || 0}</div>
                    <p className="text-xs text-emerald-600/70">Tasks completed recently</p>
                  </div>
                </div>

                {/* Activity Feed */}
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
                  <div className="flex items-center gap-2 mb-6">
                    <Clock size={18} className="text-slate-400" />
                    <h3 className="text-base font-bold text-slate-900">Activity Feed</h3>
                  </div>
                  <div className="space-y-0 relative before:absolute before:inset-0 before:ml-4 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-200 before:to-transparent">
                    {deptActivityRes.recent_activities?.length > 0 ? (
                      deptActivityRes.recent_activities.map((act: any) => (
                        <div key={act.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active py-4">
                          <div className="flex items-center justify-center w-8 h-8 rounded-full border border-white bg-slate-100 text-slate-500 shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 shadow-sm z-10">
                            {act.event_type.includes('complet') ? <CheckCircle2 size={14} className="text-emerald-500" /> : <Activity size={14} />}
                          </div>
                          <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2rem)] p-4 rounded-xl border border-slate-100 bg-white shadow-xs">
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-bold text-slate-900 text-sm">{act.actor_name}</span>
                              <span className="text-[10px] font-semibold text-slate-400">{new Date(act.created_at).toLocaleDateString()}</span>
                            </div>
                            <p className="text-xs text-slate-600 mb-2">{act.description}</p>
                            <p className="text-[10px] font-bold text-indigo-600 bg-indigo-50 inline-block px-2 py-0.5 rounded truncate max-w-full">
                              {act.task_title}
                            </p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500 italic text-center py-8">No recent activity found.</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit Modal */}
      {dept && (
        <DepartmentModal 
          open={isEditModalOpen} 
          onClose={() => setIsEditModalOpen(false)} 
          department={dept} 
          orgId={1} // Assuming orgId 1 for now
        />
      )}
    </div>
  );
}
