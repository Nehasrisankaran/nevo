import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { bugsService } from '../../services/bugsService';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { Avatar } from '../../components/ui';

interface Props {
  projectId: number;
}

export default function ProjectQATab({ projectId }: Props) {
  const navigate = useNavigate();
  const { data: bugs = [], isLoading } = useQuery({
    queryKey: ['bugs', 'project', projectId],
    queryFn: () => bugsService.getBugs({ project_id: projectId })
  });

  if (isLoading) {
    return <div className="p-10 text-center text-slate-500">Loading Q/A data...</div>;
  }

  if (bugs.length === 0) {
    return (
      <div className="p-20 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
        <CheckCircle2 className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
        <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-200">No Defects Found</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">There are currently no bugs or defects reported by the Q/A team for this project.</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">QA Defects & Analysis</h3>
        </div>
        <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300 tabular-nums">
          {bugs.length} Defects
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-slate-50/80 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-100 dark:border-slate-800">
            <tr>
              <th className="px-5 py-3">ID</th>
              <th className="px-5 py-3 w-full">Defect</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Priority</th>
              <th className="px-5 py-3">Assignee</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {bugs.map((bug: any) => {
              const assigneeName = bug.assignee?.full_name || bug.assignee_name || 'Unassigned';
              return (
                <tr 
                  key={bug.id} 
                  onClick={() => navigate(`/bugs/${bug.id}`)}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                >
                  <td className="px-5 py-3.5 font-mono text-slate-500 dark:text-slate-400 text-xs font-medium">{bug.bug_id}</td>
                  <td className="px-5 py-3.5 font-medium text-slate-800 dark:text-slate-100">{bug.title}</td>
                  <td className="px-5 py-3.5">
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium border capitalize bg-slate-50 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700">
                      {bug.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium border capitalize bg-slate-50 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700">
                      {bug.priority}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Avatar name={assigneeName} size="xs" />
                      <span className={assigneeName === 'Unassigned' ? 'text-slate-400 italic text-xs' : 'text-slate-700 dark:text-slate-300 text-xs'}>
                        {assigneeName}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
