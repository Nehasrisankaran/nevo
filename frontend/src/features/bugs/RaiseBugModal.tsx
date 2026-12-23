import React, { useState, useRef } from 'react';
import { Modal, Button, Input } from '../../components/ui';
import { bugsService } from '../../services/bugsService';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../stores/authStore';
import { orgApi, projectApi } from '../../services/api';
import { Bold, Italic, Code, Heading, List, ListOrdered, Calendar, AlertCircle, LayoutGrid, CheckCircle2, Users } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  taskId?: number;
  projectId?: number;
  projectName?: string;
}

export default function RaiseBugModal({ isOpen, onClose, taskId, projectId: initialProjectId, projectName }: Props) {
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const orgId = user?.organization_id;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('high');
  const [issueType, setIssueType] = useState<string>('Bug');
  const [teamsInvolved, setTeamsInvolved] = useState<string>('');
  const [environment, setEnvironment] = useState<string[]>([]);
  const [eta, setEta] = useState<string>('');
  const [assigneeId, setAssigneeId] = useState<string>('automatic');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectId?.toString() || '');

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const insertMarkdown = (prefix: string, suffix: string = '') => {
    const el = textareaRef.current;
    if (!el) return;
    
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const text = description;
    
    const before = text.substring(0, start);
    const selected = text.substring(start, end) || 'text';
    const after = text.substring(end);
    
    const newText = before + prefix + selected + suffix + after;
    setDescription(newText);
    
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 0);
  };

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', orgId],
    queryFn: async () => (await projectApi.list(orgId!)).data,
    enabled: !!orgId,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees', orgId],
    queryFn: async () => (await orgApi.employees(orgId!)).data,
    enabled: !!orgId,
  });

  const createBug = useMutation({
    mutationFn: async () => {
      await bugsService.createBug({
        project_id: taskId ? initialProjectId : parseInt(selectedProjectId),
        task_id: taskId,
        title,
        description,
        priority,
        issue_type: issueType,
        teams_involved: teamsInvolved,
        environment: environment.join(', '),
        eta: eta || undefined,
        assignee_id: assigneeId === 'automatic' ? undefined : parseInt(assigneeId),
        reported_by_id: undefined,
      } as any);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bugs'] });
      if (taskId) qc.invalidateQueries({ queryKey: ['task', taskId] });
      onClose();
      setTitle('');
      setDescription('');
      setEnvironment([]);
      setEta('');
      setAssigneeId('automatic');
      setIssueType('Bug');
      setTeamsInvolved('');
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || (!taskId && !selectedProjectId)) return;
    createBug.mutate();
  };

  const toggleEnv = (env: string) => {
    setEnvironment(prev => prev.includes(env) ? prev.filter(e => e !== env) : [...prev, env]);
  };

  return (
    <Modal open={isOpen} onClose={onClose} title="Report an Issue" size="xl">
      <form onSubmit={handleSubmit} className="flex flex-col h-[85vh] max-h-[800px] overflow-hidden bg-slate-50/50">
        
        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          
          {/* Section: Core Details */}
          <div className="space-y-5">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-200 pb-2">Core Details</h3>
            
            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Project <span className="text-red-500">*</span></label>
                <div className="relative">
                  <select 
                    disabled={!!taskId} 
                    value={taskId ? 'locked' : selectedProjectId}
                    onChange={e => setSelectedProjectId(e.target.value)}
                    className={`w-full pl-10 pr-4 py-2 border rounded-xl text-sm appearance-none focus:outline-none transition-shadow ${!!taskId ? 'bg-slate-100 text-slate-500 cursor-not-allowed border-slate-200' : 'bg-white text-slate-900 border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 shadow-sm'}`}
                    required={!taskId}
                  >
                    {taskId ? (
                      <option value="locked">{projectName}</option>
                    ) : (
                      <>
                        <option value="" disabled>Select a project</option>
                        {projects.map((p: any) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </>
                    )}
                  </select>
                  <LayoutGrid className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  {!taskId && <div className="absolute right-3.5 top-1/2 -translate-y-1/2 border-l-2 border-b-2 border-slate-400 w-2 h-2 transform -rotate-45"></div>}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Issue type <span className="text-red-500">*</span></label>
                <div className="relative">
                  <select 
                    value={issueType}
                    onChange={e => setIssueType(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-xl bg-white text-sm text-slate-900 appearance-none focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 shadow-sm"
                  >
                    <option value="Bug">Bug</option>
                    <option value="Fix">Fix</option>
                    <option value="Enhancement">Enhancement</option>
                    <option value="Task">Task</option>
                    <option value="Question">Question</option>
                  </select>
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 bg-indigo-100 text-indigo-600 rounded-md flex items-center justify-center shadow-sm">
                    <div className="w-2 h-2 bg-indigo-600 rounded-full" />
                  </div>
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 border-l-2 border-b-2 border-slate-400 w-2 h-2 transform -rotate-45"></div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Summary <span className="text-red-500">*</span></label>
              <Input 
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Briefly describe the issue (e.g. 'Login button unresponsive on Safari')"
                required
                className="w-full font-medium text-slate-900 placeholder:text-slate-400 border-slate-300 rounded-xl focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 shadow-sm py-2.5"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Description <span className="text-red-500">*</span></label>
              <div className="border border-slate-300 rounded-xl overflow-hidden focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all bg-white shadow-sm">
                <div className="flex items-center gap-0.5 border-b border-slate-200 bg-slate-50/80 px-2 py-1.5">
                  <button type="button" onClick={() => insertMarkdown('## ')} className="p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 rounded-md transition-colors" title="Heading"><Heading className="w-4 h-4" /></button>
                  <div className="w-px h-4 bg-slate-300 mx-1"></div>
                  <button type="button" onClick={() => insertMarkdown('**', '**')} className="p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 rounded-md transition-colors" title="Bold"><Bold className="w-4 h-4" /></button>
                  <button type="button" onClick={() => insertMarkdown('*', '*')} className="p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 rounded-md transition-colors" title="Italic"><Italic className="w-4 h-4" /></button>
                  <button type="button" onClick={() => insertMarkdown('`', '`')} className="p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 rounded-md transition-colors" title="Code"><Code className="w-4 h-4" /></button>
                  <div className="w-px h-4 bg-slate-300 mx-1"></div>
                  <button type="button" onClick={() => insertMarkdown('- ')} className="p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 rounded-md transition-colors" title="Bullet List"><List className="w-4 h-4" /></button>
                  <button type="button" onClick={() => insertMarkdown('1. ')} className="p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 rounded-md transition-colors" title="Numbered List"><ListOrdered className="w-4 h-4" /></button>
                </div>
                <textarea 
                  ref={textareaRef}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Steps to Reproduce:&#10;1. Go to...&#10;2. Click on...&#10;&#10;Expected Result:&#10;&#10;Actual Result:"
                  className="w-full border-0 focus:ring-0 resize-y min-h-[180px] rounded-none rounded-b-xl px-4 py-3 bg-white text-sm outline-none"
                  required
                />
              </div>
            </div>
          </div>

          {/* Section: Context & Classification */}
          <div className="space-y-5 pt-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-200 pb-2">Classification</h3>
            
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-3">Priority Level</label>
              <div className="grid grid-cols-4 gap-3">
                {[
                  { value: 'critical', label: 'Highest', color: 'red' },
                  { value: 'high', label: 'High', color: 'orange' },
                  { value: 'medium', label: 'Medium', color: 'blue' },
                  { value: 'low', label: 'Low', color: 'slate' }
                ].map(p => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setPriority(p.value as any)}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-sm font-semibold transition-all ${priority === p.value 
                      ? 'bg-' + p.color + '-50 border-' + p.color + '-300 text-' + p.color + '-700 ring-2 ring-' + p.color + '-500/20 shadow-sm'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'}`}
                  >
                    {priority === p.value ? <CheckCircle2 className={`w-4 h-4 text-${p.color}-600`} /> : <AlertCircle className="w-4 h-4 opacity-50" />}
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-3">Environment</label>
              <div className="flex flex-wrap gap-2">
                {['Production', 'Q/A', 'Development'].map(env => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => toggleEnv(env)}
                    className={`px-4 py-1.5 rounded-full text-sm font-semibold border transition-all ${environment.includes(env) 
                      ? 'bg-slate-900 border-slate-900 text-white shadow-md' 
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}
                  >
                    {env}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-3">Teams Involved</label>
              <div className="relative max-w-sm">
                <select 
                  value={teamsInvolved}
                  onChange={e => setTeamsInvolved(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl bg-white text-sm text-slate-900 appearance-none focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 shadow-sm"
                >
                  <option value="" disabled>Select Team</option>
                  <option value="Frontend">Frontend</option>
                  <option value="Backend">Backend</option>
                  <option value="Business Analysist">Business Analysist</option>
                  <option value="AI Team">AI Team</option>
                </select>
                <Users className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <div className="absolute right-3.5 top-1/2 -translate-y-1/2 border-l-2 border-b-2 border-slate-400 w-2 h-2 transform -rotate-45"></div>
              </div>
            </div>
          </div>

          {/* Section: Tracking */}
          <div className="space-y-5 pt-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-200 pb-2">Tracking & Assignment</h3>
            
            <div className="grid grid-cols-2 gap-6">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-semibold text-slate-700">Assignee</label>
                  <button type="button" onClick={() => {
                    const empId = employees.find((e: any) => e.user_id === user?.id)?.id;
                    setAssigneeId(empId ? empId.toString() : 'automatic');
                  }} className="text-xs font-semibold text-blue-600 hover:text-blue-700">Assign to me</button>
                </div>
                <div className="relative">
                  <select 
                    value={assigneeId}
                    onChange={e => setAssigneeId(e.target.value)}
                    className="w-full pl-4 pr-10 py-2.5 border border-slate-300 rounded-xl text-sm appearance-none bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 shadow-sm"
                  >
                    <option value="automatic">Automatic (Unassigned)</option>
                    {employees.map((emp: any) => (
                      <option key={emp.id} value={emp.id}>{emp.full_name}</option>
                    ))}
                  </select>
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 border-l-2 border-b-2 border-slate-400 w-2 h-2 transform -rotate-45"></div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">ETA (Optional)</label>
                <div className="relative">
                  <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input 
                    type="date"
                    value={eta}
                    onChange={e => setEta(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 shadow-sm text-slate-700"
                  />
                </div>
              </div>
            </div>
            
            <div className="p-4 bg-blue-50/50 rounded-xl border border-blue-100/50 flex items-center justify-between">
               <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-0.5">Reporter</label>
                  <p className="text-xs text-slate-500">This bug will be reported under your name</p>
               </div>
               <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-full shadow-sm">
                 <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-bold">
                   {user?.full_name?.charAt(0) || 'U'}
                 </div>
                 <span className="text-sm font-semibold text-slate-700">{user?.full_name}</span>
               </div>
            </div>
          </div>
          
        </div>

        <div className="p-5 bg-white border-t border-slate-200 flex justify-end gap-3 z-10 shrink-0">
          <Button type="button" variant="ghost" onClick={onClose} className="rounded-xl px-5">Cancel</Button>
          <Button type="submit" variant="primary" disabled={createBug.isPending} className="rounded-xl px-6 shadow-sm">
            {createBug.isPending ? 'Creating...' : 'Create issue'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
