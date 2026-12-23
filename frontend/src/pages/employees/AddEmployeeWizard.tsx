import { useState } from 'react';
import { Modal, Button, Input, Select } from '../../components/ui';
import type { Department, Employee } from '../../types';
import { AlertCircle, Sparkles } from 'lucide-react';

interface AddEmployeeWizardProps {
  open: boolean;
  onClose: () => void;
  departments: Department[];
  employees: Employee[];
  onSubmit: (formData: any) => Promise<void>;
  isSubmitting: boolean;
}

const FANAM_ROLES = [
  { role: 'employee', title: 'Employee' },
  { role: 'manager', title: 'Manager' },
  { role: 'hr', title: 'HR' },
  { role: 'admin', title: 'Admin' },
  { role: 'qa', title: 'QA' }
];

const EMPLOYMENT_TYPES = [
  'Permanent',
  'Contract',
  'Intern',
  'Consultant',
  'Part-Time'
];

const EMPLOYMENT_STATUSES = [
  'Active',
  'Probation',
  'Notice Period',
  'Suspended'
];

export default function AddEmployeeWizard({
  open,
  onClose,
  departments,
  employees,
  onSubmit,
  isSubmitting,
}: AddEmployeeWizardProps) {
  const [errorMsg, setErrorMsg] = useState('');

  const [formData, setFormData] = useState({
    // Basic Details
    full_name: '',
    employee_code: 'FNM000',
    personal_email: '',
    work_email: '',
    phone: '',
    dob: '',
    blood_group: '',
    current_address: '',
    emergency_contact: '',
    
    // Employment Details
    date_joined: new Date().toISOString().split('T')[0],
    designation: '',
    department_id: '',
    employment_type: 'Permanent',
    reporting_manager_id: '',
    location: '',
    branch: '',
    employment_status: 'Active',
    app_role: 'employee',
    initial_password: 'pwd123',
  });

  const canProceed = () => {
    if (!formData.full_name.trim()) return false;
    if (!formData.work_email.trim() || !formData.work_email.includes('@')) return false;
    if (!formData.designation.trim()) return false;
    if (!formData.department_id) return false;
    if (!formData.initial_password || formData.initial_password.length < 4) return false;
    return true;
  };

  const handleFinalSubmit = async () => {
    try {
      setErrorMsg('');
      const duplicate = employees.some(e => e.email?.toLowerCase() === formData.work_email.trim().toLowerCase());
      if (duplicate) {
        setErrorMsg(`An employee with work email "${formData.work_email}" already exists.`);
        return;
      }
      await onSubmit({ ...formData });
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create employee. Please try again.');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add New Employee" size="xl">
      <div className="flex flex-col h-[650px] max-h-[85vh]">
        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
          {errorMsg && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-red-700 text-xs font-medium">
              <AlertCircle size={18} className="flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-8 max-w-3xl mx-auto">
            {/* Section 1: Basic Details */}
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-1">1. Employee Basic Details</h3>
                <div className="h-px bg-slate-200 w-full mb-4"></div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Full Name *"
                  placeholder="Arun Kumar"
                  value={formData.full_name}
                  onChange={e => setFormData(p => ({ ...p, full_name: e.target.value }))}
                />
                <Input
                  label="Employee ID *"
                  value={formData.employee_code}
                  onChange={e => setFormData(p => ({ ...p, employee_code: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Official Company Email *"
                  type="email"
                  placeholder="arun@company.com"
                  value={formData.work_email}
                  onChange={e => setFormData(p => ({ ...p, work_email: e.target.value }))}
                />
                <Input
                  label="Personal Email"
                  type="email"
                  placeholder="arun.personal@gmail.com"
                  value={formData.personal_email}
                  onChange={e => setFormData(p => ({ ...p, personal_email: e.target.value }))}
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Mobile Number"
                  placeholder="+91 98765 43210"
                  value={formData.phone}
                  onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Date of Birth"
                  type="date"
                  value={formData.dob}
                  onChange={e => setFormData(p => ({ ...p, dob: e.target.value }))}
                />
                <Select
                  label="Blood Group"
                  value={formData.blood_group}
                  onChange={e => setFormData(p => ({ ...p, blood_group: e.target.value }))}
                >
                  <option value="">— Select —</option>
                  {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Current Address"
                  placeholder="123 Main St, City"
                  value={formData.current_address}
                  onChange={e => setFormData(p => ({ ...p, current_address: e.target.value }))}
                />
                <Input
                  label="Emergency Contact Details"
                  placeholder="Name / Relationship / Phone"
                  value={formData.emergency_contact}
                  onChange={e => setFormData(p => ({ ...p, emergency_contact: e.target.value }))}
                />
              </div>
            </div>

            {/* Section 2: Employment Details */}
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-1">2. Employment Details</h3>
                <div className="h-px bg-slate-200 w-full mb-4"></div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Date of Joining"
                  type="date"
                  value={formData.date_joined}
                  onChange={e => setFormData(p => ({ ...p, date_joined: e.target.value }))}
                />
                <Input
                  label="Designation *"
                  placeholder="Software Engineer"
                  value={formData.designation}
                  onChange={e => setFormData(p => ({ ...p, designation: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Department *"
                  value={formData.department_id}
                  onChange={e => setFormData(p => ({ ...p, department_id: e.target.value }))}
                >
                  <option value="">— Select Department —</option>
                  {departments.map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </Select>
                <Select
                  label="Employment Type"
                  value={formData.employment_type}
                  onChange={e => setFormData(p => ({ ...p, employment_type: e.target.value }))}
                >
                  {EMPLOYMENT_TYPES.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700">Reporting Manager</label>
                  <select
                    value={formData.reporting_manager_id}
                    onChange={e => setFormData(p => ({ ...p, reporting_manager_id: e.target.value }))}
                    className="w-full text-sm border border-slate-200 bg-white rounded-xl p-3 outline-none focus:ring-2 focus:ring-blue-400 text-slate-800"
                  >
                    <option value="">— None —</option>
                    {employees.map(e => (
                      <option key={e.id} value={e.id}>
                        {e.full_name} ({e.designation || 'Staff'})
                      </option>
                    ))}
                  </select>
                </div>
                <Select
                  label="Employment Status"
                  value={formData.employment_status}
                  onChange={e => setFormData(p => ({ ...p, employment_status: e.target.value }))}
                >
                  {EMPLOYMENT_STATUSES.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Work Location"
                  placeholder="HQ / Remote"
                  value={formData.location}
                  onChange={e => setFormData(p => ({ ...p, location: e.target.value }))}
                />
                <Input
                  label="Branch"
                  placeholder="Chennai"
                  value={formData.branch}
                  onChange={e => setFormData(p => ({ ...p, branch: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="System Role *"
                  value={formData.app_role}
                  onChange={e => setFormData(p => ({ ...p, app_role: e.target.value }))}
                >
                  {FANAM_ROLES.map(r => (
                    <option key={r.role} value={r.role}>{r.title}</option>
                  ))}
                </Select>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">Initial Login Password *</label>
                    <button
                      type="button"
                      onClick={() => setFormData(p => ({ ...p, initial_password: `Pwd!${Math.random().toString(36).slice(-6)}` }))}
                      className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
                    >
                      Generate Random
                    </button>
                  </div>
                  <Input
                    type="text"
                    placeholder="e.g. pwd123"
                    value={formData.initial_password}
                    onChange={e => setFormData(p => ({ ...p, initial_password: e.target.value }))}
                  />
                  <p className="text-[11px] text-slate-400">Default is pwd123. Employee will use this to sign in.</p>
                </div>
              </div>

            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-end gap-3 flex-shrink-0">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            loading={isSubmitting}
            onClick={handleFinalSubmit}
            disabled={!canProceed()}
          >
            <Sparkles size={16} /> Create Employee
          </Button>
        </div>
      </div>
    </Modal>
  );
}
