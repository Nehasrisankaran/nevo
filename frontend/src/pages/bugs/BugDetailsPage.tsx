import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { orgApi } from '../../services/api';
import { MessageSquare, Activity, ArrowLeft, Calendar, CheckCircle2, AlertCircle, LayoutGrid, Edit2, Check, Users, Link as LinkIcon, Briefcase, Settings2 } from 'lucide-react';
import { bugsService } from '../../services/bugsService';
import type { Bug, BugStatus } from '../../types';
import { useAuthStore } from '../../stores/authStore';
import { Skeleton } from '../../components/ui';

export default function BugDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [bug, setBug] = useState<Bug | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);

  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>('');

  useEffect(() => {
    if (id) loadBug(id);
  }, [id]);

  const loadBug = async (bugId: string | number) => {
    try {
      setLoading(true);
      const data = await bugsService.getBug(bugId);
      setBug(data);
    } catch (err) {
      console.error('Failed to load bug details:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateBug = async (updates: Partial<Bug>) => {
    if (!bug) return;
    try {
      setStatusUpdating(true);
      await bugsService.updateBug(bug.id, updates);
      await loadBug(bug.id);
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to update bug. Check your permissions.');
    } finally {
      setStatusUpdating(false);
      setEditingField(null);
    }
  };

  const orgId = user?.organization_id;
  const { data: employees = [] } = useQuery({
    queryKey: ['employees', orgId],
    queryFn: async () => (await orgApi.employees(orgId!)).data,
    enabled: !!orgId,
  });

  const startEditing = (field: string, value: string) => {
    if (!isEditMode) return;
    setEditingField(field);
    setEditValue(value || '');
  };

  const saveEdit = async () => {
    if (editingField && bug) {
      await handleUpdateBug({ [editingField]: editValue });
    }
  };
  
  const handleUpdateStatus = (newStatus: BugStatus) => handleUpdateBug({ status: newStatus });

  if (loading) return (
    <div className="max-w-7xl mx-auto pb-20 p-6 md:p-10 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm my-6 animate-pulse">
      {/* Header Skeleton */}
      <div className="mb-10 flex items-start gap-4">
        <Skeleton className="w-10 h-10 rounded-xl shrink-0 mt-1" />
        <div className="space-y-3 w-full">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Skeleton className="h-6 w-20 rounded-lg" />
              <Skeleton className="h-6 w-24 rounded-lg" />
            </div>
            <Skeleton className="h-9 w-32 rounded-xl" />
          </div>
          <Skeleton className="h-9 w-3/4 max-w-2xl rounded-lg" />
          <div className="flex items-center gap-6 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Skeleton className="h-4 w-32 rounded" />
            <Skeleton className="h-4 w-28 rounded" />
            <Skeleton className="h-4 w-36 rounded" />
          </div>
        </div>
      </div>

      {/* Body Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 lg:gap-16">
        <div className="lg:col-span-2 space-y-8">
          <div className="space-y-3">
            <Skeleton className="h-5 w-32 rounded" />
            <Skeleton className="h-36 w-full rounded-xl" />
          </div>
          <div className="space-y-3">
            <Skeleton className="h-5 w-40 rounded" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        </div>
        <div className="space-y-6">
          <Skeleton className="h-5 w-24 rounded" />
          <div className="space-y-4">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
  
  if (!bug) return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-500">
      <AlertCircle className="w-12 h-12 text-red-400 mb-4" />
      <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">Issue Not Found</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400">The bug you are looking for does not exist or you lack access.</p>
      <button onClick={() => navigate('/bugs')} className="mt-6 px-4 py-2 bg-indigo-600 text-white rounded-xl font-medium text-sm hover:bg-indigo-700 active:scale-[0.98] transition-all shadow-sm">Back to Bugs</button>
    </div>
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'in_progress': return 'bg-blue-100 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'closed': return 'bg-purple-100 dark:bg-purple-950/40 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800';
      case 'deferred': return 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700';
      case 'reopened': return 'bg-red-100 dark:bg-red-950/40 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800';
      default: return 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700';
    }
  };

  return (
    <div className="max-w-7xl mx-auto pb-20 p-6 md:p-10 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm my-6 min-h-screen">
      {/* Header Section */}
      <div className="mb-10 flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="flex items-start gap-4 w-full">
          <button 
            onClick={() => navigate('/bugs')} 
            className="p-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all duration-150 active:scale-95 shrink-0 mt-1 text-slate-500 dark:text-slate-400 border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
            title="Back to bugs"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="space-y-3 w-full">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200/60 dark:border-slate-700">{bug.bug_id}</span>
                <span className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider border ${getStatusColor(bug.status)}`}>
                  {bug.status === 'closed' ? 'QA VERIFIED' : bug.status.replace('_', ' ')}
                </span>
              </div>
              
              <button 
                onClick={() => setIsEditMode(!isEditMode)} 
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-150 active:scale-[0.98] border shadow-sm ${
                  isEditMode 
                    ? 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700 shadow-indigo-500/20' 
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                }`}
              >
                {isEditMode ? (
                  <>
                    <Check className="w-4 h-4" /> Done Editing
                  </>
                ) : (
                  <>
                    <Settings2 className="w-4 h-4" /> Edit Details
                  </>
                )}
              </button>
            </div>
            
            {editingField === 'title' && isEditMode ? (
              <div className="flex items-center gap-2 mt-1 w-full max-w-3xl">
                <input 
                  type="text" 
                  value={editValue} 
                  onChange={e => setEditValue(e.target.value)} 
                  className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-slate-100 border-b-2 border-indigo-500 focus:outline-none bg-transparent w-full pb-1"
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && saveEdit()}
                />
                <button onClick={saveEdit} className="p-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 active:scale-95 transition-all shadow-sm"><Check className="w-5 h-5"/></button>
              </div>
            ) : (
              <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-slate-100 leading-tight group flex items-start gap-3 max-w-4xl tracking-tight">
                {bug.title}
                {isEditMode && (
                  <button onClick={() => startEditing('title', bug.title)} className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-indigo-600 transition-opacity bg-slate-50 dark:bg-slate-800 rounded-lg mt-1 shrink-0">
                    <Edit2 className="w-4 h-4" />
                  </button>
                )}
              </h1>
            )}

            <div className="flex flex-wrap items-center gap-6 text-sm text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800 w-full max-w-4xl">
              <div className="flex items-center gap-2 mt-2">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span className="tabular-nums">Opened {new Date(bug.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
              </div>
              {bug.module && (
                <div className="flex items-center gap-2 mt-2">
                  <LayoutGrid className="w-4 h-4 text-slate-400" />
                  <span>Module: <span className="font-medium text-slate-700 dark:text-slate-300">{bug.module}</span></span>
                </div>
              )}
              {bug.project_id && (
                <div className="flex items-center gap-2 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors mt-2" onClick={() => navigate(`/projects/${bug.project_id}`)}>
                  <Briefcase className="w-4 h-4 text-slate-400" />
                  <span>Project: <span className="font-medium underline decoration-slate-300 underline-offset-4">{bug.project_name || bug.project_id}</span></span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 lg:gap-14">
        
        {/* Main Content Area */}
        <div className="lg:col-span-2 space-y-10">
          
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-slate-400" />
                Description
              </h2>
              {editingField !== 'description' && isEditMode && (
                <button onClick={() => startEditing('description', bug.description)} className="text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                  <Edit2 className="w-3.5 h-3.5" /> Edit
                </button>
              )}
            </div>
            
            <div className="pt-2">
              {editingField === 'description' && isEditMode ? (
                <div className="space-y-4">
                  <textarea 
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    className="w-full min-h-[280px] border border-slate-300 dark:border-slate-700 rounded-xl p-5 text-sm focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 font-mono leading-relaxed resize-y bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 shadow-sm"
                    placeholder="Describe the bug in detail..."
                  />
                  <div className="flex justify-end gap-3">
                    <button onClick={() => setEditingField(null)} className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold rounded-xl hover:bg-slate-50 dark:hover:bg-slate-750 shadow-sm active:scale-[0.98] transition-all">Cancel</button>
                    <button onClick={saveEdit} className="px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 shadow-sm active:scale-[0.98] transition-all">Save Description</button>
                  </div>
                </div>
              ) : (
                <div className="prose prose-sm md:prose-base prose-slate dark:prose-invert max-w-none text-slate-700 dark:text-slate-300 leading-relaxed">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{bug.description || '*No description provided.*'}</ReactMarkdown>
                </div>
              )}
            </div>
          </div>
          
          <div className="space-y-4">
             <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
               <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                 <Activity className="w-4 h-4 text-slate-400" />
                 Activity Timeline
               </h2>
             </div>
             <div className="py-12 text-center bg-slate-50/60 dark:bg-slate-800/30 rounded-2xl border border-slate-200/60 dark:border-slate-800 border-dashed">
               <div className="w-12 h-12 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-sm border border-slate-200/80 dark:border-slate-700">
                 <MessageSquare className="w-5 h-5 text-slate-400 dark:text-slate-500" />
               </div>
               <p className="text-sm text-slate-700 dark:text-slate-200 font-semibold">No activity yet</p>
               <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-sm mx-auto">Comments, stage transitions, and audit logs will appear here.</p>
             </div>
          </div>
        </div>

        {/* Sidebar Metadata */}
        <div className="space-y-8">
          <div className="space-y-5 bg-slate-50/50 dark:bg-slate-800/40 p-6 rounded-2xl border border-slate-200/70 dark:border-slate-800">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider pb-3 border-b border-slate-200 dark:border-slate-800">Properties</h3>
            
            <div className="space-y-5">
              {/* Developer Status Row */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Developer Status</label>
                {isEditMode ? (
                  <div className="relative">
                    <select
                      value={bug.developer_status || 'open'}
                      onChange={(e) => handleUpdateBug({ developer_status: e.target.value })}
                      disabled={statusUpdating}
                      className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 block p-2.5 pr-10 shadow-sm cursor-pointer"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="on_hold">On Hold</option>
                      <option value="fixed">Fixed</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/></svg>
                    </div>
                  </div>
                ) : (
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 capitalize py-0.5">
                    {(bug.developer_status || 'open').replace('_', ' ')}
                  </div>
                )}
              </div>

              {/* Status Row */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">QA Verification Status</label>
                {isEditMode ? (
                  <div className="relative">
                    <select
                      value={bug.status}
                      onChange={(e) => handleUpdateStatus(e.target.value as BugStatus)}
                      disabled={statusUpdating}
                      className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 block p-2.5 pr-10 shadow-sm cursor-pointer"
                    >
                      <option value="open">Pending QA</option>
                      <option value="in_progress">In Progress</option>
                      <option value="closed">QA Verified</option>
                      <option value="reopened">Reopened</option>
                      <option value="deferred">Deferred</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/></svg>
                    </div>
                  </div>
                ) : (
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 capitalize py-0.5">
                    {bug.status === 'closed' ? 'QA Verified' : bug.status.replace('_', ' ')}
                  </div>
                )}
              </div>

              {/* Assignee Row */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Assignee</label>
                {isEditMode ? (
                  <div className="relative">
                    <select
                      value={bug.assignee_id || 'unassigned'}
                      onChange={(e) => handleUpdateBug({ assignee_id: e.target.value === 'unassigned' ? null : parseInt(e.target.value) })}
                      disabled={statusUpdating}
                      className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 block p-2.5 pr-10 shadow-sm cursor-pointer"
                    >
                      <option value="unassigned">Unassigned</option>
                      {employees.map((emp: any) => (
                        <option key={emp.id} value={emp.id}>{emp.full_name}</option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/></svg>
                    </div>
                  </div>
                ) : (
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 py-0.5 flex items-center gap-2">
                    {bug.assignee?.full_name || bug.assignee_name || 'Unassigned'}
                  </div>
                )}
              </div>

              {/* Priority Row */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Priority</label>
                {isEditMode ? (
                  <div className="relative">
                    <select
                      value={bug.priority || 'medium'}
                      onChange={(e) => handleUpdateBug({ priority: e.target.value as any })}
                      disabled={statusUpdating}
                      className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 block p-2.5 pr-10 shadow-sm cursor-pointer capitalize"
                    >
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/></svg>
                    </div>
                  </div>
                ) : (
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 capitalize py-0.5">
                    {bug.priority || 'Medium'}
                  </div>
                )}
              </div>

              {/* Environment Row */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Environment</label>
                {isEditMode ? (
                  <div className="relative">
                    <select
                      value={bug.environment || ''}
                      onChange={(e) => handleUpdateBug({ environment: e.target.value })}
                      disabled={statusUpdating}
                      className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 block p-2.5 pr-10 shadow-sm cursor-pointer"
                    >
                      <option value="" disabled>Select Environment</option>
                      <option value="Production">Production</option>
                      <option value="Q/A">Q/A</option>
                      <option value="Development">Development</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/></svg>
                    </div>
                  </div>
                ) : (
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-200 py-0.5">
                    {bug.environment || <span className="text-slate-400 dark:text-slate-500 italic font-normal">None specified</span>}
                  </div>
                )}
              </div>
              
              {/* Teams Involved Row */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Teams Involved</label>
                {isEditMode ? (
                  <div className="relative">
                    <select
                      value={bug.teams_involved || ''}
                      onChange={(e) => handleUpdateBug({ teams_involved: e.target.value })}
                      disabled={statusUpdating}
                      className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 block p-2.5 pr-10 shadow-sm cursor-pointer"
                    >
                      <option value="" disabled>Select Team</option>
                      <option value="Frontend">Frontend</option>
                      <option value="Backend">Backend</option>
                      <option value="Business Analysist">Business Analysist</option>
                      <option value="AI Team">AI Team</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                      <Users className="h-4 w-4" />
                    </div>
                  </div>
                ) : (
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2 py-0.5">
                    {bug.teams_involved ? (
                      <>{bug.teams_involved}</>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500 italic font-normal">None specified</span>
                    )}
                  </div>
                )}
              </div>

              {/* Evidence URL Row */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Evidence URL</label>
                {editingField === 'evidence_url' && isEditMode ? (
                  <div className="flex flex-col gap-2">
                    <input 
                      type="url"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      placeholder="https://..."
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium rounded-xl p-2.5 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 focus:border-indigo-500 shadow-sm"
                      autoFocus
                      onKeyDown={e => e.key === 'Enter' && saveEdit()}
                    />
                    <div className="flex justify-end gap-2">
                      <button onClick={() => setEditingField(null)} className="px-3 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors">Cancel</button>
                      <button onClick={saveEdit} className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm active:scale-95">Save</button>
                    </div>
                  </div>
                ) : isEditMode ? (
                  <div 
                    onClick={() => startEditing('evidence_url', (bug as any).evidence_url || '')}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium rounded-xl p-2.5 cursor-text hover:border-indigo-300 dark:hover:border-indigo-500 transition-all min-h-[42px] flex items-center gap-2 overflow-hidden shadow-sm"
                  >
                    <LinkIcon className="w-4 h-4 text-slate-400 shrink-0" />
                    {(bug as any).evidence_url ? (
                      <span className="truncate text-indigo-600 dark:text-indigo-400">{(bug as any).evidence_url}</span>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500 font-normal italic">No link provided</span>
                    )}
                  </div>
                ) : (
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2 overflow-hidden py-0.5">
                    {bug.evidence_url ? (
                      <a href={bug.evidence_url} target="_blank" rel="noreferrer" className="truncate text-indigo-600 dark:text-indigo-400 hover:underline hover:text-indigo-700" onClick={e => e.stopPropagation()}>
                        {bug.evidence_url}
                      </a>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500 italic font-normal">No link provided</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-5 bg-slate-50/50 dark:bg-slate-800/40 p-6 rounded-2xl border border-slate-200/70 dark:border-slate-800">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider pb-3 border-b border-slate-200 dark:border-slate-800">Timeline & Resolution</h3>
            
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Expected Resolution (ETA)</label>
                {isEditMode ? (
                  <div className="relative">
                    <input 
                      type="date"
                      value={bug.eta ? bug.eta.split('T')[0] : ''}
                      onChange={(e) => handleUpdateBug({ eta: e.target.value })}
                      disabled={statusUpdating}
                      className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 block p-2.5 shadow-sm cursor-pointer"
                    />
                  </div>
                ) : (
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 py-0.5 tabular-nums">
                    {bug.eta ? new Date(bug.eta).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : <span className="text-slate-400 dark:text-slate-500 italic font-normal">Not set</span>}
                  </div>
                )}
              </div>
              
              {bug.closed_at && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Closed Date</label>
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200 py-0.5 tabular-nums">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    {new Date(bug.closed_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
