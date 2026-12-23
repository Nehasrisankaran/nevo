import { useQuery } from '@tanstack/react-query';
import { projectApi } from '../services/api';

export function useHybridMilestones(orgId: number | undefined) {
  // 1. Fetch SharePoint Milestones
  const { data: pmData, isLoading: isPmLoading } = useQuery({
    queryKey: ['hybrid_sharepoint_milestones'],
    queryFn: async () => {
      // SharePoint data fetching disabled per user request
      return [];
    }
  });

  // 2. Fetch Fanam DB Milestones (Aggregated across projects)
  const { data: wmTasks, isLoading: isWmLoading } = useQuery({
    queryKey: ['hybrid_fanam_milestones', orgId],
    queryFn: async () => {
      if (!orgId) return [];
      try {
        const projRes = await projectApi.list(orgId);
        const projects = Array.isArray(projRes.data) ? projRes.data : [];
        let allMilestones: any[] = [];
        
        for (const proj of projects) {
          try {
            const milesRes = await projectApi.getMilestones(proj.id);
            const miles = Array.isArray(milesRes.data) ? milesRes.data : [];
            allMilestones = [...allMilestones, ...miles.map((m: any) => ({...m, project_name: proj.name}))];
          } catch {
            // Ignore single project fetch failures
          }
        }
        return allMilestones;
      } catch {
        return [];
      }
    },
    enabled: !!orgId,
  });

  // 3. Normalize and combine
  const spNormalized = (pmData || []).map((m: any) => ({
    ...m,
    source: 'sharepoint',
    hybrid_id: `sp-${m.row_id || m.target_milestone || Math.random()}`,
  }));

  const wmNormalized = (wmTasks || []).map((m: any) => ({
    ...m,
    project: m.project_name || 'FANAM Project',
    target_milestone: m.name,
    week_start_date: m.target_date,
    deadline: m.target_date,
    dependencies: m.description,
    achieved: m.status === 'completed' || m.status === 'achieved',
    risks_faced: '',
    source: 'fanam_db',
    hybrid_id: `wm-${m.id}`,
  }));

  const allMilestones = [...spNormalized, ...wmNormalized];

  return {
    milestones: allMilestones,
    isLoading: isPmLoading || isWmLoading
  };
}
