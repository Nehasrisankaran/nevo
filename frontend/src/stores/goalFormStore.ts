import { create } from 'zustand';

interface GoalFormState {
  isOpen: boolean;
  level: string;
  goalType: string;
  formData: {
    title: string;
    description: string;
    start_date: string;
    target_date: string;
    target_value: string;
    unit: string;
    weight: string;
    owner_id: string | number;
    department_id: string | number;
    parent_goal_id: string | number;
  };
  setIsOpen: (isOpen: boolean) => void;
  setLevel: (level: string) => void;
  setGoalType: (type: string) => void;
  setFormData: (data: Partial<GoalFormState['formData']>) => void;
  resetForm: (defaultOwnerId?: string | number, defaultDeptId?: string | number) => void;
}

const defaultFormData = {
  title: '',
  description: '',
  start_date: new Date().toISOString().split('T')[0],
  target_date: '',
  target_value: '',
  unit: '%',
  weight: '10',
  owner_id: '',
  department_id: '',
  parent_goal_id: ''
};

export const useGoalFormStore = create<GoalFormState>((set) => ({
  isOpen: false,
  level: 'individual',
  goalType: 'quantitative',
  formData: defaultFormData,
  setIsOpen: (isOpen) => set({ isOpen }),
  setLevel: (level) => set({ level }),
  setGoalType: (goalType) => set({ goalType }),
  setFormData: (data) => set((state) => ({ formData: { ...state.formData, ...data } })),
  resetForm: (defaultOwnerId = '', defaultDeptId = '') => set({
    level: 'individual',
    goalType: 'quantitative',
    formData: {
      ...defaultFormData,
      start_date: new Date().toISOString().split('T')[0],
      owner_id: defaultOwnerId,
      department_id: defaultDeptId
    }
  })
}));
