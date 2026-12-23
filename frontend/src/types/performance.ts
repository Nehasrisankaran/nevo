export interface WorkSummary {
  completed_tasks: number;
  in_progress_tasks: number;
  pending_tasks: number;
  delayed_tasks: number;
  overdue_tasks: number;
  total_projects: number;
  total_sprints: number;
  tickets_resolved: number;
}

export interface EmployeeProfileContext {
  id: number;
  name: string;
  role?: string;
  department_name?: string;
  manager_name?: string;
}

export interface PerformanceReportContext {
  employee: EmployeeProfileContext;
  review_period: string;
  goals: any[];
  alignments: any[];
  metrics: any;
  work_summary: WorkSummary;
  ai_analysis?: any;
  report_id?: number;
  status?: string;
}

export interface OrganizationKPIs {
  total_employees: number;
  active_goals: number;
  completed_goals: number;
  active_projects: number;
  completed_tasks: number;
  average_goal_progress: number;
  average_performance_score: number;
}

export interface DepartmentPerformance {
  department_id: number;
  department_name: string;
  employee_count: number;
  goal_count: number;
  average_goal_progress: number;
  average_task_completion: number;
  average_performance_score: number;
}

export interface OrganizationPerformanceContext {
  kpis: OrganizationKPIs;
  departments: DepartmentPerformance[];
}
