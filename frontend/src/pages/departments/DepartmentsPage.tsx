import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../stores/authStore';
import { orgApi } from '../../services/api';
import { Building2, Search, Plus, Filter, Users, ArrowRight, CheckCircle2, UserCheck } from 'lucide-react';
import { Spinner, Button } from '../../components/ui';
import DepartmentModal from './DepartmentModal';

export default function DepartmentsPage() {
  const navigate = useNavigate();
  const { orgId } = useAuthStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { data: departmentsRes, isLoading } = useQuery({
    queryKey: ['departments', orgId],
    queryFn: () => orgApi.departments(orgId!).then(res => res.data),
    enabled: !!orgId
  });

  const departments = departmentsRes || [];

  const filteredDepartments = departments?.filter((d: any) =>
    d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (d.code && d.code.toLowerCase().includes(searchQuery.toLowerCase()))
  ) || [];

  const totalEmployees = departments?.reduce((acc: number, d: any) => acc + (d.employee_count || 0), 0) || 0;
  const activeDepartments = departments?.filter((d: any) => d.status === 'active').length || 0;
  const departmentsWithHeads = departments?.filter((d: any) => !!d.head).length || 0;

  return (
    <div className="w-full px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Departments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Organize people, teams, responsibilities, and department workload.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Search departments..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent w-64"
            />
          </div>
          <button className="p-2 text-slate-500 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors">
            <Filter size={18} />
          </button>
          <Button onClick={() => setIsModalOpen(true)} variant="primary" className="flex items-center gap-2 rounded-xl">
            <Plus size={16} />
            <span>Add Department</span>
          </Button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 p-5 rounded-2xl shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] hover:shadow-[0_8px_20px_-6px_rgba(6,81,237,0.08)] hover:-translate-y-0.5 transition-all flex flex-col justify-between group">
          <div className="flex justify-between items-start mb-3">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Departments</p>
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600 group-hover:scale-105 transition-transform">
              <Building2 size={18} />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-slate-800 tracking-tight">{departments?.length || 0}</p>
        </div>

        <div className="bg-white border border-slate-200/90 p-5 rounded-2xl shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] hover:shadow-[0_8px_20px_-6px_rgba(6,81,237,0.08)] hover:-translate-y-0.5 transition-all flex flex-col justify-between group">
          <div className="flex justify-between items-start mb-3">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Employees</p>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 group-hover:scale-105 transition-transform">
              <Users size={18} />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-slate-800 tracking-tight">{totalEmployees}</p>
        </div>

        <div className="bg-white border border-slate-200/90 p-5 rounded-2xl shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] hover:shadow-[0_8px_20px_-6px_rgba(6,81,237,0.08)] hover:-translate-y-0.5 transition-all flex flex-col justify-between group">
          <div className="flex justify-between items-start mb-3">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Active Units</p>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 group-hover:scale-105 transition-transform">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-emerald-600 tracking-tight">{activeDepartments}</p>
        </div>

        <div className="bg-white border border-slate-200/90 p-5 rounded-2xl shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] hover:shadow-[0_8px_20px_-6px_rgba(6,81,237,0.08)] hover:-translate-y-0.5 transition-all flex flex-col justify-between group">
          <div className="flex justify-between items-start mb-3">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Assigned Heads</p>
            <div className="p-2 rounded-xl bg-purple-50 text-purple-600 group-hover:scale-105 transition-transform">
              <UserCheck size={18} />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-slate-800 tracking-tight">{departmentsWithHeads}</p>
        </div>
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="flex justify-center py-20"><Spinner className="w-8 h-8" /></div>
      ) : filteredDepartments.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center shadow-xs">
          <Building2 size={48} className="mx-auto text-slate-300 mb-4" />
          <h3 className="text-lg font-bold text-slate-800 mb-1">No departments found</h3>
          <p className="text-sm text-slate-500 mb-4">Create departments to organize your employees.</p>
          <Button onClick={() => setIsModalOpen(true)} variant="primary">Add Department</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredDepartments.map((dept: any) => (
            <div 
              key={dept.id} 
              className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_2px_10px_-3px_rgba(6,81,237,0.04)] hover:shadow-[0_12px_24px_-6px_rgba(6,81,237,0.1)] hover:-translate-y-1 hover:border-blue-200/90 transition-all duration-200 flex flex-col h-full group"
            >
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  {/* Card Header: Icon, Name, Code & Status */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform shadow-2xs">
                        <Building2 size={22} className="text-blue-600" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 text-lg group-hover:text-blue-600 transition-colors truncate" title={dept.name}>
                          {dept.name}
                        </h3>
                        {dept.code && (
                          <span className="inline-block mt-0.5 text-[10px] font-bold font-mono tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/60">
                            {dept.code}
                          </span>
                        )}
                      </div>
                    </div>
                    {dept.status === 'active' ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 shadow-2xs flex-shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200/60 flex-shrink-0">
                        Inactive
                      </span>
                    )}
                  </div>

                  {/* Description */}
                  <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed min-h-[32px] mb-4">
                    {dept.description || 'No description provided for this department.'}
                  </p>
                </div>

                <div>
                  {/* Team Members Count Metric Bar */}
                  <div className="flex items-center justify-between p-3 bg-slate-50/80 rounded-xl border border-slate-100 mb-3.5">
                    <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <Users size={14} className="text-slate-400" />
                      Team Members
                    </span>
                    <span className="text-sm font-extrabold text-slate-800">
                      {dept.employee_count || 0} <span className="text-[11px] font-normal text-slate-400">members</span>
                    </span>
                  </div>

                  {/* Department Lead */}
                  {dept.head ? (
                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-slate-200/70 shadow-2xs">
                      <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center text-xs ring-2 ring-white flex-shrink-0">
                        {dept.head.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Department Lead</p>
                        <p className="text-xs font-bold text-slate-800 truncate">{dept.head.name}</p>
                      </div>
                      <span className="text-[10px] font-medium text-indigo-600 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md">
                        Lead
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50/60 border border-dashed border-slate-200">
                      <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center text-xs flex-shrink-0">
                        ?
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Department Lead</p>
                        <p className="text-xs text-slate-400 italic">No head assigned</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Button */}
              <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/50 rounded-b-2xl">
                <button
                  onClick={() => navigate(`/departments/${dept.id}`)}
                  className="w-full py-2 px-4 bg-white hover:bg-blue-600 text-slate-700 hover:text-white border border-slate-200 hover:border-blue-600 text-xs font-bold rounded-xl transition-all shadow-2xs hover:shadow-sm flex items-center justify-center gap-2 group/btn cursor-pointer"
                >
                  <span>View Department Details</span>
                  <ArrowRight size={14} className="group-hover/btn:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modals */}
      <DepartmentModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        orgId={orgId || 1}
      />
    </div>
  );
}
