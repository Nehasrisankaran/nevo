import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { learningApi, resolveFileUrl } from '../../services/learningApi';
import { orgApi } from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { GraduationCap, Upload, FolderSearch, X, Edit, Trash2 } from 'lucide-react';
import { useState, useEffect } from 'react';

function UploadMaterialModal({ isOpen, onClose, initialData }: { isOpen: boolean; onClose: () => void; initialData?: any }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [fileType, setFileType] = useState('LINK');
  const [fileUrl, setFileUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        setTitle(initialData.title || '');
        setFileType(initialData.file_type || 'LINK');
        setFileUrl(initialData.file_url || '');
      } else {
        setTitle('');
        setFileType('LINK');
        setFileUrl('');
      }
      setFile(null);
    }
  }, [isOpen, initialData]);

  const isEdit = !!initialData;

  const saveMutation = useMutation({
    mutationFn: (formData: FormData) => isEdit ? learningApi.updateMaterial(initialData.id, formData) : learningApi.createMaterial(formData),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learningMaterials'] });
      setTitle('');
      setFileUrl('');
      setFile(null);
      onClose();
    }
  });

  if (!isOpen) return null;

  const handleSave = () => {
    const formData = new FormData();
    formData.append('title', title);
    formData.append('file_type', fileType);
    if (fileType === 'LINK') {
      formData.append('file_url', fileUrl);
    } else if (file) {
      formData.append('file', file);
    } else if (isEdit && fileUrl) {
      formData.append('file_url', fileUrl);
    }
    saveMutation.mutate(formData);
  };

  const isUploadType = fileType !== 'LINK';

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-[#131b2e] rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">{isEdit ? 'Edit Material' : 'Upload Learning Material'}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
            <X size={20} />
          </button>
        </div>
        <div className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Title</label>
            <input 
              type="text" 
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500" 
              placeholder="e.g. React Onboarding Guide" 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Material Type</label>
            <select 
              value={fileType}
              onChange={(e) => setFileType(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
            >
              <option value="LINK">Link / URL</option>
              <option value="PDF">PDF Document</option>
              <option value="DOC">Word Document</option>
              <option value="IMAGE">Image</option>
              <option value="VIDEO">Video</option>
            </select>
          </div>
          
          {!isUploadType ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Resource URL</label>
              <input 
                type="url" 
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500" 
                placeholder="https://..." 
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Upload File {isEdit && fileUrl && '(Leave empty to keep current)'}</label>
              <input 
                type="file" 
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm" 
              />
            </div>
          )}
        </div>
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer">
            Cancel
          </button>
          <button 
            onClick={handleSave}
            disabled={!title || (!isUploadType && !fileUrl) || (isUploadType && !file && !isEdit) || saveMutation.isPending}
            className="px-4 py-2 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            {saveMutation.isPending ? 'Saving...' : 'Save Material'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PMInternManagementPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<any>(null);
  const qc = useQueryClient();
  const { orgId } = useAuthStore();
  
  const { data: employeesData } = useQuery({
    queryKey: ['employees', orgId],
    queryFn: async () => (await orgApi.employees(orgId!)).data,
    enabled: !!orgId
  });

  const { data: logsData } = useQuery({
    queryKey: ['allLearningLogs'],
    queryFn: async () => (await learningApi.getLogs()).data,
  });

  const { data: materialsData } = useQuery({
    queryKey: ['learningMaterials'],
    queryFn: async () => (await learningApi.getMaterials()).data,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => learningApi.deleteMaterial(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['learningMaterials'] })
  });

  const handleDelete = (id: number) => {
    if (confirm('Are you sure you want to delete this material?')) {
      deleteMutation.mutate(id);
    }
  };

  const handleEdit = (m: any) => {
    setEditingMaterial(m);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setEditingMaterial(null);
    setIsModalOpen(false);
  };

  const interns = employeesData?.filter((e: any) => e.employee_type === 'Learning Intern' || e.employee_type === 'Hybrid Intern') || [];
  const logs = logsData || [];
  const materials = materialsData || [];

  return (
    <div className="p-8 space-y-6 bg-slate-50 dark:bg-[#0b0f19] min-h-screen">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-purple-100 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400">
            <GraduationCap size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Intern Management</h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm">Monitor intern progress and manage learning materials.</p>
          </div>
        </div>
        <button 
          onClick={() => { setEditingMaterial(null); setIsModalOpen(true); }}
          className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
        >
          <Upload size={16} /> Upload Material
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#131b2e] p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h2 className="text-base font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
            <GraduationCap size={18} className="text-purple-500"/>
            Active Interns
          </h2>
          <div className="space-y-4">
            {interns.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No interns found in the organization.</p>
            ) : (
              interns.map((intern: any) => {
                const internLogs = logs.filter((l: any) => l.intern_id === intern.user_id);
                const completed = internLogs.filter((l: any) => l.status === 'Completed').length;
                const total = internLogs.length;
                const pct = total === 0 ? 0 : Math.round((completed / total) * 100);

                return (
                  <div key={intern.id} className="flex items-center justify-between p-4 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/40 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-white">{intern.full_name || intern.email}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Track: {intern.employee_type || 'Not Set'} • Dept: {intern.department_name || 'N/A'}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{completed}/{total} Tasks</p>
                      <div className="w-24 h-2 bg-slate-200 dark:bg-slate-800 rounded-full mt-2 overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#131b2e] p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h2 className="text-base font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
            <FolderSearch size={18} className="text-blue-500"/>
            Uploaded Materials
          </h2>
          <div className="space-y-3">
            {materials.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No materials uploaded yet.</p>
            ) : (
              materials.map((m: any) => (
                <div key={m.id} className="flex items-center justify-between p-3 rounded-lg border border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700 transition-all">
                  <div>
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{m.title}</p>
                    <a href={resolveFileUrl(m.file_url)} target="_blank" rel="noreferrer" className="text-xs text-blue-500 hover:underline">View Document</a>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded">
                      {m.file_type || 'LINK'}
                    </span>
                    <button onClick={() => handleEdit(m)} className="text-slate-400 hover:text-blue-500 cursor-pointer" title="Edit">
                      <Edit size={16} />
                    </button>
                    <button onClick={() => handleDelete(m.id)} className="text-slate-400 hover:text-red-500 cursor-pointer" title="Delete">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      <UploadMaterialModal isOpen={isModalOpen} onClose={handleCloseModal} initialData={editingMaterial} />
    </div>
  );
}
