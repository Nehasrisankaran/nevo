import React from 'react';
import { useAuthStore } from '../../stores/authStore';
import { PageShell, PageHeader, Skeleton, Button } from '../../components/ui';
import { Briefcase, Plus, Users, AlertCircle, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';

import { resolveDashboardRole, getDashboardConfig } from './config/dashboardConfig';
import type { DashboardRole } from './config/dashboardConfig';
import { useDashboard } from './services/dashboardService';
import { 
  EmployeeDashboard, 
  ManagerDashboard, 
  AdminDashboard, 
  ProjectManagerDashboard, 
  HRDashboard 
} from './containers';

// ── Empty workspace onboarding ────────────────────────────
function EmptyWorkspace() {
  return (
    <PageShell>
      <PageHeader showBack={false} title="Welcome to Fanam PM" subtitle="Your account isn't linked to an organization yet." />
      <div className="max-w-xl mx-auto mt-12 text-center">
        <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
          <Briefcase size={28} className="text-blue-500" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Welcome to Fanam PM</h2>
        <p className="text-slate-500 text-sm mb-8">Let's get your workspace moving.</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/projects"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-700 transition-colors shadow-sm"
          >
            <Plus size={16} /> Create your first project
          </Link>
          <Link
            to="/people"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-200 text-slate-700 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors"
          >
            <Users size={16} /> Invite your team
          </Link>
        </div>
      </div>
    </PageShell>
  );
}

// ── Registry ──────────────────────────────────────────────
const dashboardRegistry: Record<DashboardRole, React.FC<any>> = {
  employee: EmployeeDashboard,
  manager: ManagerDashboard,
  admin: AdminDashboard,
  project_manager: ProjectManagerDashboard,
  hr: HRDashboard,
  department_head: ManagerDashboard, // Fallback to Manager for now until implemented
  ceo: AdminDashboard, // Fallback to Admin for now until implemented
};

// ── Dispatcher ────────────────────────────────────────────
export default function DashboardPage() {
  const { orgId, user } = useAuthStore();
  const { data, isLoading, isError, refetch } = useDashboard();

  if (!orgId) {
    return <EmptyWorkspace />;
  }

  if (isLoading) {
    return (
      <PageShell>
        <div className="space-y-8 animate-in fade-in duration-200">
          {/* Header Skeleton */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-4 w-40" />
            </div>
            <div className="flex items-center gap-3">
              <Skeleton className="h-9 w-28 rounded-xl" />
              <Skeleton className="h-9 w-24 rounded-xl" />
            </div>
          </div>

          {/* Metric Cards Skeleton */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="p-5 bg-white dark:bg-[#131b2e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="w-8 h-8 rounded-xl" />
                </div>
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-3 w-32" />
              </div>
            ))}
          </div>

          {/* Main Grid Skeleton */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 p-6 bg-white dark:bg-[#131b2e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-4 w-20" />
              </div>
              <Skeleton className="h-64 w-full rounded-xl" />
            </div>
            <div className="p-6 bg-white dark:bg-[#131b2e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                <Skeleton className="h-5 w-28" />
              </div>
              <div className="space-y-3">
                {[1, 2, 3].map(i => (
                  <Skeleton key={i} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </PageShell>
    );
  }

  if (isError) {
    return (
      <PageShell>
        <div className="flex flex-col items-center justify-center py-20 px-4 text-center max-w-md mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200/80 dark:border-red-800/50 flex items-center justify-center text-red-500 mb-4 shadow-2xs">
            <AlertCircle size={28} />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-1.5 tracking-tight">Unable to load dashboard</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
            There was a problem communicating with the server. Please check your connection and retry.
          </p>
          <Button
            variant="primary"
            onClick={() => refetch()}
            className="shadow-sm"
          >
            <RefreshCw size={15} />
            Try again
          </Button>
        </div>
      </PageShell>
    );
  }

  // 1. Determine effective role (Backend is authority, fallback to frontend user role if not present)
  let backendRoleStr = data?.role;
  if (!backendRoleStr) backendRoleStr = user?.role;
  const role = resolveDashboardRole(backendRoleStr);
  
  // 2. Resolve role configuration
  const config = getDashboardConfig(role);
  
  // 3. Dispatch to appropriate role dashboard
  const DashboardComponent = dashboardRegistry[role];

  if (!DashboardComponent) {
    return (
      <PageShell>
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <h2 className="text-xl font-bold text-slate-800 mb-2">Dashboard Not Configured</h2>
          <p className="text-slate-500 text-sm max-w-md">
            Your current role does not have a configured dashboard view. Please contact your administrator.
          </p>
        </div>
      </PageShell>
    );
  }

  return (
    <DashboardComponent 
      user={user} 
      config={config} 
      data={data}
    />
  );
}
