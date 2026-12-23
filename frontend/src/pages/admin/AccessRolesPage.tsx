import { useState, useMemo, useRef, useEffect } from 'react';
import { Users, Key, Layout, Save, Loader2, Check, Search, ChevronDown, X } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { accessApi, orgApi } from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { cn } from '../../utils';

export default function AccessRolesPage() {
  const [activeTab, setActiveTab] = useState<'modules' | 'roles' | 'overrides'>('modules');
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const orgId = user?.organization_id;

  const { data, isLoading } = useQuery({
    queryKey: ['access-policies', orgId],
    queryFn: async () => {
      const res = await accessApi.getPolicies(orgId!);
      return res.data;
    },
    enabled: !!orgId
  });

  const { data: employeesData } = useQuery({
    queryKey: ['employees', orgId],
    queryFn: async () => {
      const res = await orgApi.employees(orgId!);
      return res.data;
    },
    enabled: !!orgId
  });

  // Local state to track changes before saving
  const [localPolicies, setLocalPolicies] = useState<any[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  
  useMemo(() => {
    if (data) setLocalPolicies(data);
  }, [data]);

  const mutation = useMutation({
    mutationFn: async (newPolicies: any[]) => {
      await accessApi.updatePolicies(orgId!, { policies: newPolicies });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['access-policies', orgId] });
      setTimeout(() => {
        mutation.reset();
      }, 3000);
    }
  });

  const handleSave = () => {
    mutation.mutate(localPolicies);
  };

  // --- MODULE TAB LOGIC ---
  const toggleModule = (moduleName: string) => {
    setLocalPolicies(prev => {
      const existing = prev.find(p => p.target_type === 'module' && p.target_id === moduleName);
      if (existing) {
        return prev.map(p => 
          p === existing 
            ? { ...p, rules: { ...p.rules, is_active: p.rules.is_active === false ? true : false } } 
            : p
        );
      } else {
        return [...prev, { target_type: 'module', target_id: moduleName, rules: { is_active: false } }];
      }
    });
  };

  const getModuleStatus = (moduleName: string) => {
    const policy = localPolicies.find(p => p.target_type === 'module' && p.target_id === moduleName);
    return policy ? policy.rules.is_active !== false : true; // Default true if no policy
  };

  // --- ROLE TAB LOGIC ---
  const ROLES = ['manager', 'team_lead', 'hr', 'employee', 'intern']; 

  const handleRoleToggle = (role: string, moduleName: string, action: 'view' | 'edit' | 'delete') => {
    setLocalPolicies(prev => {
      const existing = prev.find(p => p.target_type === 'role' && p.target_id === role);
      
      let newRules = existing ? { ...existing.rules } : {};
      let moduleActions = Array.isArray(newRules[moduleName]) ? [...newRules[moduleName]] : [];
      
      if (moduleActions.includes(action)) {
        moduleActions = moduleActions.filter(a => a !== action);
        // If you revoke view, it auto-revokes edit and delete
        if (action === 'view') moduleActions = [];
        // If you revoke edit, auto-revoke delete
        if (action === 'edit') moduleActions = moduleActions.filter(a => a !== 'delete');
      } else {
        moduleActions.push(action);
        // If you grant delete, it auto-grants view and edit
        if (action === 'delete') {
          if (!moduleActions.includes('view')) moduleActions.push('view');
          if (!moduleActions.includes('edit')) moduleActions.push('edit');
        }
        // If you grant edit, it auto-grants view
        if (action === 'edit' && !moduleActions.includes('view')) moduleActions.push('view');
      }
      
      newRules[moduleName] = moduleActions;

      if (existing) {
        return prev.map(p => p === existing ? { ...p, rules: newRules } : p);
      } else {
        return [...prev, { target_type: 'role', target_id: role, rules: newRules }];
      }
    });
  };

  const hasRolePerm = (role: string, moduleName: string, action: 'view' | 'edit' | 'delete') => {
    const policy = localPolicies.find(p => p.target_type === 'role' && p.target_id === role);
    if (!policy || !policy.rules[moduleName]) return false;
    return policy.rules[moduleName].includes(action);
  };

  // --- USER OVERRIDES TAB LOGIC ---
  const handleUserToggle = (userId: string, moduleName: string, action: 'view' | 'edit' | 'delete' | 'DENY') => {
    setLocalPolicies(prev => {
      const existing = prev.find(p => p.target_type === 'user' && p.target_id === userId);
      
      let newRules = existing ? { ...existing.rules } : {};
      let moduleActions = newRules[moduleName];
      
      if (moduleActions === undefined) {
        // Initialize from role permissions
        const emp = employeesData?.find((e: any) => String(e.user_id) === userId);
        const role = emp?.role || 'employee';
        moduleActions = [];
        if (hasRolePerm(role, moduleName, 'view')) moduleActions.push('view');
        if (hasRolePerm(role, moduleName, 'edit')) moduleActions.push('edit');
        if (hasRolePerm(role, moduleName, 'delete')) moduleActions.push('delete');
      } else {
        moduleActions = [...moduleActions];
      }
      
      if (moduleActions.includes(action)) {
        moduleActions = moduleActions.filter((a: string) => a !== action);
        if (action === 'view') moduleActions = moduleActions.filter((a: string) => a !== 'edit' && a !== 'delete');
        if (action === 'edit') moduleActions = moduleActions.filter((a: string) => a !== 'delete');
      } else {
        // If clicking DENY, clear others
        if (action === 'DENY') {
          moduleActions = ['DENY'];
        } else {
          moduleActions = moduleActions.filter((a: string) => a !== 'DENY');
          moduleActions.push(action);
          if (action === 'delete') {
            if (!moduleActions.includes('view')) moduleActions.push('view');
            if (!moduleActions.includes('edit')) moduleActions.push('edit');
          }
          if (action === 'edit' && !moduleActions.includes('view')) moduleActions.push('view');
        }
      }
      
      newRules[moduleName] = moduleActions;
      // Note: We DO NOT delete empty arrays. An empty array [] means an override of NO permissions.

      if (existing) {
        return prev.map(p => p === existing ? { ...p, rules: newRules } : p);
      } else {
        return [...prev, { target_type: 'user', target_id: userId, rules: newRules }];
      }
    });
  };

  const [userFilter, setUserFilter] = useState<'all' | 'external' | 'internal'>('all');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [isComboboxOpen, setIsComboboxOpen] = useState(false);
  const comboboxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (comboboxRef.current && !comboboxRef.current.contains(event.target as Node)) {
        setIsComboboxOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredEmployees = useMemo(() => {
    if (!employeesData) return [];
    let list = employeesData;
    if (userFilter === 'external') list = list.filter((e: any) => e.is_external);
    if (userFilter === 'internal') list = list.filter((e: any) => !e.is_external);
    if (employeeSearch.trim()) {
      const q = employeeSearch.toLowerCase().trim();
      list = list.filter((e: any) => 
        (e.full_name && e.full_name.toLowerCase().includes(q)) ||
        (e.email && e.email.toLowerCase().includes(q)) ||
        (e.employee_code && e.employee_code.toLowerCase().includes(q)) ||
        (e.designation && e.designation.toLowerCase().includes(q))
      );
    }
    return list;
  }, [employeesData, userFilter, employeeSearch]);

  const selectedEmployee = useMemo(() => {
    if (!selectedUserId || !employeesData) return null;
    return employeesData.find((e: any) => String(e.user_id) === String(selectedUserId));
  }, [selectedUserId, employeesData]);

  const applyPreset = (userId: string, preset: 'attendance_only' | 'standard_employee' | 'clear') => {
    setLocalPolicies(prev => {
      const existing = prev.find(p => p.target_type === 'user' && p.target_id === userId);
      
      let newRules: Record<string, string[]> = {};
      if (preset === 'attendance_only') {
        newRules = {
          attendance: ['view', 'edit'],
          dashboard: ['view'],
          my_work: ['DENY'],
          projects: ['DENY'],
          team: ['DENY'],
          departments: ['DENY'],
          employees: ['DENY'],
          calendar: ['DENY'],
          project_manager: ['DENY'],
          bugs: ['DENY'],
          interns: ['DENY'],
          settings: ['view'],
          access_roles: ['DENY']
        };
      } else if (preset === 'standard_employee') {
        newRules = {
          attendance: ['view', 'edit'],
          dashboard: ['view'],
          my_work: ['view', 'edit'],
          projects: ['view', 'edit'],
          team: ['view'],
          calendar: ['view'],
          settings: ['view']
        };
      } else if (preset === 'clear') {
        return prev.filter(p => !(p.target_type === 'user' && p.target_id === userId));
      }

      if (existing) {
        return prev.map(p => p === existing ? { ...p, rules: newRules } : p);
      } else {
        return [...prev, { target_type: 'user', target_id: userId, rules: newRules }];
      }
    });
  };

  const hasUserPerm = (userId: string, moduleName: string, action: 'view' | 'edit' | 'delete' | 'DENY') => {
    const policy = localPolicies.find(p => p.target_type === 'user' && p.target_id === userId);
    
    // If an explicit override exists for this module, use it
    if (policy && policy.rules[moduleName] !== undefined) {
      return policy.rules[moduleName].includes(action);
    }
    
    // Otherwise, fall back to showing their inherited Role permissions
    if (action === 'DENY') return false;
    const emp = employeesData?.find((e: any) => String(e.user_id) === userId);
    const role = emp?.role || 'employee';
    return hasRolePerm(role, moduleName, action);
  };

  const AVAILABLE_MODULES = [
    { id: 'dashboard', label: 'Dashboard', desc: 'Main overview and personal metrics.' },
    { id: 'my_work', label: 'My Work', desc: 'Personal tasks and daily schedule.' },
    { id: 'projects', label: 'Projects', desc: 'Kanban boards, task assignments, and gantt charts.' },
    { id: 'team', label: 'Team', desc: 'Team overview and specific team management.' },
    { id: 'departments', label: 'Departments', desc: 'Department level metrics and structures.' },
    { id: 'employees', label: 'Employees', desc: 'Employee directory and profiles.' },
    { id: 'calendar', label: 'Calendar', desc: 'Global calendar for events and deadlines.' },
    { id: 'attendance', label: 'Attendance', desc: 'Daily check-ins, logs, and leave requests.' },
    { id: 'project_manager', label: 'Project Manager', desc: 'High-level utilization and delivery risk reports.' },
    { id: 'bugs', label: 'Q/A Analysis', desc: 'Quality assurance and bug tracking.' },
    { id: 'interns', label: 'Interns', desc: 'Intern learning tracker and management.' },
    { id: 'settings', label: 'Settings', desc: 'Account and organization settings.' },
    { id: 'access_roles', label: 'Access & Roles', desc: 'Permission management for the organization.' },
  ];

  return (
    <div className="p-6 w-full flex flex-col h-full">
      <div className="flex items-center justify-between mb-6 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
            Access & Roles Management
          </h1>
          <p className="text-slate-500 mt-1">Configure global modules, role permissions, and specific user overrides.</p>
        </div>
        
        <button 
          onClick={handleSave}
          disabled={mutation.isPending}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg font-medium shadow-sm transition-all disabled:opacity-50 cursor-pointer"
        >
          {mutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
          {mutation.isPending ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>
      
      {/* Tabs */}
      <div className="flex border-b border-slate-200 mb-6 shrink-0">
        <button
          onClick={() => setActiveTab('modules')}
          className={`flex items-center gap-2 px-4 py-3 font-medium text-sm border-b-2 transition-colors cursor-pointer ${
            activeTab === 'modules' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Layout size={16} /> Modules & Features
        </button>
        <button
          onClick={() => setActiveTab('roles')}
          className={`flex items-center gap-2 px-4 py-3 font-medium text-sm border-b-2 transition-colors cursor-pointer ${
            activeTab === 'roles' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Key size={16} /> Role Permissions
        </button>
        <button
          onClick={() => setActiveTab('overrides')}
          className={`flex items-center gap-2 px-4 py-3 font-medium text-sm border-b-2 transition-colors cursor-pointer ${
            activeTab === 'overrides' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Users size={16} /> User Overrides
        </button>
      </div>
      
      {/* Content */}
      <div className="flex-1 overflow-auto bg-white border border-slate-200 rounded-xl shadow-sm p-6 relative">
        
        {/* Saving Overlay */}
        {mutation.isSuccess && !mutation.isPending && (
           <div className="absolute top-4 right-4 bg-green-50 text-green-700 px-4 py-2 rounded-lg font-medium flex items-center gap-2 shadow-sm border border-green-200 animate-fade-in-down">
             <Check size={16} /> Saved Successfully
           </div>
        )}

        {isLoading ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-400">
            <Loader2 size={32} className="animate-spin mb-4" />
            <p>Loading policies...</p>
          </div>
        ) : (
          <>
            {/* TAB 1: MODULES */}
            {activeTab === 'modules' && (
              <div>
                <h2 className="text-lg font-semibold text-slate-800 mb-2">Global Module Toggles</h2>
                <p className="text-slate-500 text-sm mb-6 pb-6 border-b border-slate-100">
                  Turn entire sections of the application on or off for everyone. If disabled here, it overrides all role and user permissions.
                </p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {AVAILABLE_MODULES.map(mod => {
                    const isActive = getModuleStatus(mod.id);
                    return (
                      <div 
                        key={mod.id} 
                        className={cn(
                          "flex items-start gap-4 p-5 rounded-xl border transition-all",
                          isActive ? "border-blue-100 bg-blue-50/30" : "border-slate-200 bg-slate-50 opacity-75"
                        )}
                      >
                        <div className="flex-1">
                          <h3 className={cn("font-semibold text-base mb-1", isActive ? "text-slate-800" : "text-slate-500")}>
                            {mod.label}
                          </h3>
                          <p className="text-slate-500 text-sm">{mod.desc}</p>
                        </div>
                        
                        {/* Custom Toggle Switch */}
                        <button 
                          onClick={() => toggleModule(mod.id)}
                          className={cn(
                            "relative w-12 h-6 rounded-full transition-colors shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2",
                            isActive ? "bg-blue-600" : "bg-slate-300"
                          )}
                        >
                          <span 
                            className={cn(
                              "absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform",
                              isActive ? "translate-x-6" : "translate-x-0"
                            )}
                          />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
            
            {/* TAB 2: ROLES */}
            {activeTab === 'roles' && (
              <div>
                <h2 className="text-lg font-semibold text-slate-800 mb-2">Role Permissions Matrix</h2>
                <p className="text-slate-500 text-sm mb-6 pb-6 border-b border-slate-100">
                  Define what each role can do across the system. (Note: Admins and Super Admins bypass all rules and are not shown).
                </p>
                
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead>
                      <tr>
                        <th className="p-4 border-b-2 border-slate-200 bg-slate-50 font-semibold text-slate-700 w-1/4 rounded-tl-xl">Module</th>
                        {ROLES.map(role => (
                          <th key={role} className="p-4 border-b-2 border-slate-200 bg-slate-50 font-semibold text-slate-700 text-center capitalize">
                            {role.replace('_', ' ')}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {AVAILABLE_MODULES.map(mod => (
                        <tr key={mod.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-4 font-medium text-slate-800">
                            {mod.label}
                          </td>
                          {ROLES.map(role => {
                            const canView = hasRolePerm(role, mod.id, 'view');
                            const canEdit = hasRolePerm(role, mod.id, 'edit');
                            const canDelete = hasRolePerm(role, mod.id, 'delete');
                            
                            return (
                              <td key={`${mod.id}-${role}`} className="p-4 text-center">
                                <div className="flex items-center justify-center -space-x-px">
                                  <button
                                    onClick={() => handleRoleToggle(role, mod.id, 'view')}
                                    className={cn(
                                      "px-2.5 py-1.5 text-[10px] uppercase font-bold tracking-wider border transition-all focus:outline-none",
                                      mod.id === 'dashboard' ? "rounded-md" : "rounded-l-md",
                                      canView ? "bg-blue-500 border-blue-600 text-white shadow-sm relative z-20" : "bg-white border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-600 z-10"
                                    )}
                                  >
                                    View
                                  </button>
                                  
                                  {mod.id !== 'dashboard' ? (
                                    <>
                                      <button
                                        onClick={() => handleRoleToggle(role, mod.id, 'edit')}
                                        className={cn(
                                          "px-2.5 py-1.5 text-[10px] uppercase font-bold tracking-wider border transition-all focus:outline-none",
                                          canEdit ? "bg-emerald-500 border-emerald-600 text-white shadow-sm relative z-20" : "bg-white border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-600 z-10"
                                        )}
                                      >
                                        Edit
                                      </button>

                                      <button
                                        onClick={() => handleRoleToggle(role, mod.id, 'delete')}
                                        className={cn(
                                          "px-2.5 py-1.5 text-[10px] uppercase font-bold tracking-wider rounded-r-md border transition-all focus:outline-none",
                                          canDelete ? "bg-rose-500 border-rose-600 text-white shadow-sm relative z-20" : "bg-white border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-600 z-10"
                                        )}
                                      >
                                        Del
                                      </button>
                                    </>
                                  ) : null}
                                </div>
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            
            {/* TAB 3: OVERRIDES */}
            {activeTab === 'overrides' && (
              <div>
                <h2 className="text-lg font-semibold text-slate-800 mb-2">Specific User Overrides</h2>
                <p className="text-slate-500 text-sm mb-6 pb-6 border-b border-slate-100">
                  Grant or revoke specific access for an individual employee. These settings will completely override whatever permissions they normally inherit from their Role.
                </p>
                
                {/* Filter and Selection Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-6 border-b border-slate-100">
                  <div className="flex-1 min-w-[280px] max-w-md">
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-sm font-medium text-slate-700">Select Employee to Configure</label>
                      <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium text-slate-600">
                        <button
                          type="button"
                          onClick={() => setUserFilter('all')}
                          className={cn("px-2.5 py-1 rounded-md transition-colors", userFilter === 'all' ? "bg-white text-slate-900 shadow-xs" : "hover:text-slate-900")}
                        >
                          All ({employeesData?.length || 0})
                        </button>
                        <button
                          type="button"
                          onClick={() => setUserFilter('external')}
                          className={cn("px-2.5 py-1 rounded-md transition-colors", userFilter === 'external' ? "bg-white text-blue-700 shadow-xs font-semibold" : "hover:text-slate-900")}
                        >
                          External ({employeesData?.filter((e: any) => e.is_external).length || 0})
                        </button>
                        <button
                          type="button"
                          onClick={() => setUserFilter('internal')}
                          className={cn("px-2.5 py-1 rounded-md transition-colors", userFilter === 'internal' ? "bg-white text-slate-900 shadow-xs" : "hover:text-slate-900")}
                        >
                          Internal ({employeesData?.filter((e: any) => !e.is_external).length || 0})
                        </button>
                      </div>
                    </div>
                    
                    {/* Custom Searchable Combobox */}
                    <div className="relative" ref={comboboxRef}>
                      <button
                        type="button"
                        onClick={() => setIsComboboxOpen(!isComboboxOpen)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2.5 text-left text-sm flex items-center justify-between shadow-2xs hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all cursor-pointer"
                      >
                        <span className={selectedEmployee ? "text-slate-900 font-medium truncate" : "text-slate-400"}>
                          {selectedEmployee ? (
                            <>
                              {selectedEmployee.is_external && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 mr-1.5">
                                  EXTERNAL
                                </span>
                              )}
                              {selectedEmployee.full_name || 'Unknown'} 
                              <span className="text-slate-400 font-normal ml-1">
                                — {selectedEmployee.designation || 'No Designation'} ({selectedEmployee.employee_code || 'No Code'})
                              </span>
                            </>
                          ) : (
                            "-- Select Employee --"
                          )}
                        </span>
                        <ChevronDown size={16} className={cn("text-slate-400 transition-transform shrink-0 ml-2", isComboboxOpen && "transform rotate-180")} />
                      </button>

                      {/* Dropdown Menu - rendered BELOW the input with top-full mt-1.5 */}
                      {isComboboxOpen && (
                        <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden flex flex-col max-h-80 animate-in fade-in slide-in-from-top-1 duration-150">
                          {/* Search Bar inside dropdown */}
                          <div className="p-2.5 border-b border-slate-100 bg-slate-50/70 sticky top-0 z-10">
                            <div className="relative">
                              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                autoFocus
                                value={employeeSearch}
                                onChange={(e) => setEmployeeSearch(e.target.value)}
                                placeholder="Search by name, code, email, designation..."
                                className="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-200 rounded-lg text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                              />
                              {employeeSearch && (
                                <button
                                  type="button"
                                  onClick={() => setEmployeeSearch('')}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                                >
                                  <X size={12} />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Options List */}
                          <div className="overflow-y-auto flex-1 divide-y divide-slate-50 p-1">
                            {filteredEmployees.length === 0 ? (
                              <div className="py-6 text-center text-xs text-slate-400">
                                No employees found matching &quot;{employeeSearch}&quot;
                              </div>
                            ) : (
                              filteredEmployees.map((emp: any) => {
                                const isSelected = String(emp.user_id) === String(selectedUserId);
                                return (
                                  <button
                                    key={emp.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedUserId(String(emp.user_id));
                                      setIsComboboxOpen(false);
                                      setEmployeeSearch('');
                                    }}
                                    className={cn(
                                      "w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer",
                                      isSelected ? "bg-blue-50 text-blue-900 font-semibold" : "hover:bg-slate-50 text-slate-700"
                                    )}
                                  >
                                    <div className="min-w-0 pr-2">
                                      <div className="flex items-center gap-1.5 truncate">
                                        {emp.is_external && (
                                          <span className="shrink-0 text-[9px] uppercase px-1.5 py-0.2 rounded font-bold bg-blue-100 text-blue-700">
                                            EXT
                                          </span>
                                        )}
                                        <span className="truncate">{emp.full_name || 'Unknown'}</span>
                                        {emp.employee_code && (
                                          <span className="text-[10px] text-slate-400 shrink-0">({emp.employee_code})</span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                        {emp.designation || 'No Designation'} • {emp.email || 'No Email'}
                                      </div>
                                    </div>
                                    {isSelected && <Check size={14} className="text-blue-600 shrink-0" />}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {selectedUserId && (
                    <div className="flex flex-col items-end gap-1.5 self-end">
                      <span className="text-xs text-slate-500 font-medium">Quick 1-Click Templates:</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => applyPreset(selectedUserId, 'attendance_only')}
                          className="px-3 py-1.5 text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors shadow-2xs cursor-pointer"
                        >
                          🕒 Set Attendance Only
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPreset(selectedUserId, 'standard_employee')}
                          className="px-3 py-1.5 text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-300 rounded-lg hover:bg-blue-100 transition-colors shadow-2xs cursor-pointer"
                        >
                          🚀 Grant Standard Access
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPreset(selectedUserId, 'clear')}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          Reset to Role
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {!selectedUserId ? (
                  <div className="p-8 text-center text-slate-400 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 mt-4">
                     <Users size={32} className="mx-auto mb-3 opacity-20" />
                    <p>Select a user from the dropdown above to configure their specific exceptions.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto mt-4 border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr>
                          <th className="p-4 border-b-2 border-slate-200 bg-slate-50 font-semibold text-slate-700 w-1/4">Module</th>
                          <th className="p-4 border-b-2 border-slate-200 bg-slate-50 font-semibold text-slate-700 text-center">Allow View</th>
                          <th className="p-4 border-b-2 border-slate-200 bg-slate-50 font-semibold text-slate-700 text-center">Allow Edit</th>
                          <th className="p-4 border-b-2 border-slate-200 bg-slate-50 font-semibold text-slate-700 text-center">Allow Delete</th>
                          <th className="p-4 border-b-2 border-slate-200 bg-slate-50 font-semibold text-slate-700 text-center">Explicitly Deny</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {AVAILABLE_MODULES.map(mod => {
                          const canView = hasUserPerm(selectedUserId, mod.id, 'view');
                          const canEdit = hasUserPerm(selectedUserId, mod.id, 'edit');
                          const canDelete = hasUserPerm(selectedUserId, mod.id, 'delete');
                          const isDenied = hasUserPerm(selectedUserId, mod.id, 'DENY');

                          return (
                            <tr key={mod.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="p-4 font-medium text-slate-800">
                                {mod.label}
                              </td>
                              <td className="p-4 text-center">
                                <button
                                  onClick={() => handleUserToggle(selectedUserId, mod.id, 'view')}
                                  disabled={isDenied}
                                  className={cn(
                                    "px-3 py-1 text-[10px] uppercase font-bold tracking-wider rounded-md transition-all focus:outline-none w-16",
                                    canView ? "bg-blue-500 text-white shadow-sm" : "bg-slate-100 text-slate-400 hover:bg-slate-200",
                                    isDenied ? "opacity-40 cursor-not-allowed" : ""
                                  )}
                                >
                                  {canView ? 'ON' : 'OFF'}
                                </button>
                              </td>
                              <td className="p-4 text-center">
                                {mod.id !== 'dashboard' ? (
                                  <button
                                    onClick={() => handleUserToggle(selectedUserId, mod.id, 'edit')}
                                    disabled={isDenied}
                                    className={cn(
                                      "px-3 py-1 text-[10px] uppercase font-bold tracking-wider rounded-md transition-all focus:outline-none w-16",
                                      canEdit ? "bg-emerald-500 text-white shadow-sm" : "bg-slate-100 text-slate-400 hover:bg-slate-200",
                                      isDenied ? "opacity-40 cursor-not-allowed" : ""
                                    )}
                                  >
                                    {canEdit ? 'ON' : 'OFF'}
                                  </button>
                                ) : null}
                              </td>
                              <td className="p-4 text-center">
                                {mod.id !== 'dashboard' ? (
                                  <button
                                    onClick={() => handleUserToggle(selectedUserId, mod.id, 'delete')}
                                    disabled={isDenied}
                                    className={cn(
                                      "px-3 py-1 text-[10px] uppercase font-bold tracking-wider rounded-md transition-all focus:outline-none w-16",
                                      canDelete ? "bg-rose-500 text-white shadow-sm" : "bg-slate-100 text-slate-400 hover:bg-slate-200",
                                      isDenied ? "opacity-40 cursor-not-allowed" : ""
                                    )}
                                  >
                                    {canDelete ? 'ON' : 'OFF'}
                                  </button>
                                ) : null}
                              </td>
                              <td className="p-4 text-center bg-red-50/30">
                                <button
                                  onClick={() => handleUserToggle(selectedUserId, mod.id, 'DENY')}
                                  className={cn(
                                    "px-3 py-1 text-[10px] uppercase font-bold tracking-wider rounded-md transition-all focus:outline-none w-20",
                                    isDenied ? "bg-red-500 text-white shadow-sm" : "bg-white border border-red-200 text-red-400 hover:bg-red-50"
                                  )}
                                >
                                  {isDenied ? 'DENIED' : 'DENY'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
