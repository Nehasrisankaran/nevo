export interface RawTask {
  project: string;
  assignee: string;
  status: string;
  eta_str: string;
  start_date_str: string;
  task: string;
}

export interface ProjectStats {
  id: number;
  name: string;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  yetToStartTasks: number;
  overdueTasks: number;
  completionRate: number;
  assignedFrom: string | null;
  assignedUntil: string | null;
  status: 'Active' | 'Released';
  contributionPercentage: number;
}

export interface EmployeeEvaluationStats {
  name: string;
  department: string;
  role: string;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  overdueTasks: number;
  yetToStartTasks: number;
  completionRate: number;
  onTimeDelivery: number;
  project_history: ProjectStats[];
  workload: number;
}

export interface DepartmentStats {
  name: string;
  totalEmployees: number;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  yetToStartTasks: number;
  overdueTasks: number;
  completionRate: number;
  onTimeDelivery: number;
  employees: EmployeeEvaluationStats[];
}
