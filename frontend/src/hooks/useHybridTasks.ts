import { useQuery } from '@tanstack/react-query';
import { projectApi, taskApi } from '../services/api';

export function useHybridTasks(orgId: number | undefined) {
  // Fetch Fanam DB Tasks (Aggregated across projects)
  const { data: wmTasks, isLoading, refetch, isRefetching, error } = useQuery({
    queryKey: ['hybrid_fanam_tasks', orgId],
    queryFn: async () => {
      if (!orgId) return [];
      try {
        // 1. Try ultra-fast single organization-wide batch query (< 30ms)
        try {
          const bulkRes = await taskApi.allOrgTasks(orgId);
          if (Array.isArray(bulkRes.data)) {
            return bulkRes.data;
          }
        } catch {
          // Fallback to parallel project fetches if bulk endpoint unavailable
        }

        const projRes = await projectApi.list(orgId);
        const projects = Array.isArray(projRes.data) ? projRes.data : [];
        
        // 2. Fetch in parallel concurrently instead of sequential blocking loop
        const taskPromises = projects.map(proj =>
          taskApi.list(proj.id)
            .then(res => (Array.isArray(res.data) ? res.data : []).map((t: any) => ({ ...t, project_name: proj.name })))
            .catch(() => [])
        );
        const allTasks = await Promise.all(taskPromises);
        return allTasks.flat();
      } catch {
        return [];
      }
    },
    enabled: !!orgId,
  });

  const tasks = (wmTasks || []).map((t: any) => ({
    ...t,
    task: t.title,
    assignee: t.primary_owner || t.assignee?.user?.full_name || t.assignee_name || 'Unassigned',
    project: t.project_name || 'FANAM Project',
    module: t.area_module || '-',
    remarks: t.dependency_notes || '-',
    action_id: t.action_id || '-',
    status: t.status === 'in_progress' ? 'in progress' : 
            t.status === 'completed' ? 'completed' : 
            t.status === 'not_started' ? 'yet to start' : 'delayed',
    eta_str: t.due_date,
    start_date_str: t.start_date,
    source: 'fanam_db',
    hybrid_id: `wm-${t.id}`,
  }));

  return {
    tasks,
    isLoading,
    isRefetching,
    refetch,
    error,
  };
}
