import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { bugsService } from '../../services/bugsService';
import { Bug as BugIcon, Plus, Search, Eye } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Spinner, EmptyState, Badge, Button } from '../../components/ui';
import RaiseBugModal from '../../features/bugs/RaiseBugModal';

export function ProjectQAView({ projectId }: { projectId: number }) {
  const [isRaiseModalOpen, setIsRaiseModalOpen] = useState(false);
  const [search, setSearch] = useState('');

  const { data: bugs = [], isLoading } = useQuery({
    queryKey: ['project-bugs', projectId],
    queryFn: () => bugsService.getBugs({ project_id: projectId }),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  const filteredBugs = bugs.filter(
    b =>
      b.title.toLowerCase().includes(search.toLowerCase()) ||
      b.bug_id.toLowerCase().includes(search.toLowerCase())
  );

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'critical':
        return <Badge className="bg-red-50 text-red-700 border border-red-200">Critical</Badge>;
      case 'high':
        return <Badge className="bg-orange-50 text-orange-700 border border-orange-200">High</Badge>;
      case 'medium':
        return <Badge className="bg-blue-50 text-blue-700 border border-blue-200">Medium</Badge>;
      case 'low':
        return <Badge className="bg-slate-100 text-slate-700 border border-slate-200">Low</Badge>;
      default:
        return <Badge className="bg-slate-100 text-slate-700 border border-slate-200">{priority}</Badge>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'open':
        return <Badge className="bg-amber-50 text-amber-700 border border-amber-200">Open</Badge>;
      case 'in_progress':
        return <Badge className="bg-blue-50 text-blue-700 border border-blue-200">In Progress</Badge>;
      case 'resolved':
        return <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200">Resolved</Badge>;
      case 'closed':
        return <Badge className="bg-slate-100 text-slate-600 border border-slate-200">Closed</Badge>;
      default:
        return <Badge className="bg-slate-100 text-slate-600 border border-slate-200">{status.replace('_', ' ')}</Badge>;
    }
  };

  return (
    <div className="px-8 py-6">
      {/* Action Bar matching Project style */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex-1 max-w-xs">
          <Search size={14} className="text-slate-400 shrink-0" />
          <input
            type="text"
            placeholder="Filter project issues..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="text-xs text-slate-700 placeholder:text-slate-400 bg-transparent outline-none flex-1"
          />
        </div>
        <Button variant="primary" size="sm" onClick={() => setIsRaiseModalOpen(true)}>
          <Plus size={14} /> Raise Q/A Ticket
        </Button>
      </div>

      {bugs.length === 0 ? (
        <EmptyState
          icon={<BugIcon size={24} />}
          title="No Q/A items reported"
          description="There are no active Q/A tickets associated with this project."
          action={
            <Button variant="primary" size="sm" onClick={() => setIsRaiseModalOpen(true)}>
              <Plus size={14} /> Raise Q/A Ticket
            </Button>
          }
        />
      ) : filteredBugs.length === 0 ? (
        <EmptyState
          icon={<Search size={24} />}
          title="No matching tickets"
          description={`No Q/A tickets match "${search}".`}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <table className="w-full text-left border-collapse whitespace-nowrap">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="px-5 py-3">Q/A Details</th>
                <th className="px-5 py-3">Dev Status</th>
                <th className="px-5 py-3">QA Status</th>
                <th className="px-5 py-3">Priority</th>
                <th className="px-5 py-3">Timeline</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredBugs.map(bug => (
                <tr key={bug.id} className="hover:bg-slate-50/80 transition-colors group">
                  <td className="px-5 py-3.5">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                          {bug.bug_id}
                        </span>
                        {bug.issue_type && (
                          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                            {bug.issue_type}
                          </span>
                        )}
                      </div>
                      <Link
                        to={`/bugs/${bug.id}`}
                        className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors truncate max-w-sm"
                      >
                        {bug.title}
                      </Link>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    {getStatusBadge(bug.developer_status || 'open')}
                  </td>
                  <td className="px-5 py-3.5">
                    {getStatusBadge(bug.status)}
                  </td>
                  <td className="px-5 py-3.5">
                    {getPriorityBadge(bug.priority)}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex flex-col gap-0.5 text-xs text-slate-500">
                      <div>Reported: <span className="font-medium text-slate-700">{bug.created_at ? new Date(bug.created_at).toLocaleDateString() : '-'}</span></div>
                      {bug.eta && (
                        <div>ETA: <span className="font-medium text-blue-600">{new Date(bug.eta).toLocaleDateString()}</span></div>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      to={`/bugs/${bug.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                    >
                      <Eye size={13} /> View Issue
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Embedded RaiseBugModal pre-locked to this project */}
      <RaiseBugModal
        isOpen={isRaiseModalOpen}
        onClose={() => setIsRaiseModalOpen(false)}
        projectId={projectId}
      />
    </div>
  );
}
