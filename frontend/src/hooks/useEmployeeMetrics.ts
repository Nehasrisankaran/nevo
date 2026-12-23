import { useQuery } from '@tanstack/react-query';
import { projectManagerService } from '../services/projectManagerService';
import type { EmployeeEvaluationStats } from '../pages/projectManager/evaluation/types';

export function useEmployeeMetrics() {
  const { data: empRes, isLoading: loadingEmps } = useQuery({
    queryKey: ['pmEmployees'],
    queryFn: () => projectManagerService.getEmployees().then(res => res.data),
  });

  const { data: evalRes, isLoading: loadingEval } = useQuery({
    queryKey: ['pmEmployeeEvaluations'],
    queryFn: () => projectManagerService.getEmployeeEvaluations().then(res => res.data),
  });

  let stats: Record<string, EmployeeEvaluationStats> = {};
  let deptStats: Record<string, any> = {};

  if (evalRes?.employees) {
    stats = evalRes.employees;
    Object.values(stats).forEach((emp: any) => {
      const deptName = emp.department || 'Department Not Assigned';
      if (!deptStats[deptName]) {
        deptStats[deptName] = {
          name: deptName,
          totalEmployees: 0,
          totalTasks: 0,
          completedTasks: 0,
          inProgressTasks: 0,
          yetToStartTasks: 0,
          overdueTasks: 0,
          completionRate: 0,
          onTimeDelivery: 0,
          employees: []
        };
      }
      const d = deptStats[deptName];
      d.totalEmployees++;
      d.totalTasks += emp.totalTasks || 0;
      d.completedTasks += emp.completedTasks || 0;
      d.inProgressTasks += emp.inProgressTasks || 0;
      d.yetToStartTasks += emp.yetToStartTasks || 0;
      d.overdueTasks += emp.overdueTasks || 0;
      d.employees.push(emp);
    });
  }

  // Convert to array of Employee items
  const employees = (empRes?.employees || []).map((e: any, idx: number) => {
    const name = e['Employee Name'] || 'Unknown';
    const evalStats = stats[name];

    // Compute generic workload based on task volume relative to a simple threshold
    let wPct = 0;
    let wStatus = 'Healthy';
    if (evalStats) {
      const activeTaskCount = evalStats.inProgressTasks + evalStats.yetToStartTasks;
      wPct = Math.min(100, Math.round((activeTaskCount / 10) * 100));
      if (wPct < 30) wStatus = 'Underutilized';
      else if (wPct < 70) wStatus = 'Healthy';
      else if (wPct <= 100) wStatus = 'High';
      else wStatus = 'Overloaded';
      
      if (evalStats.overdueTasks > 2) wStatus = 'Overloaded';
    }

    return {
      id: idx,
      full_name: name,
      email: e['Official Email'] || 'N/A',
      department_name: e['Department'] || 'N/A',
      date_of_joining: e['Date of Joining'] || null,
      role: e['Role'] || 'Employee',
      status: 'active',
      workload_status: wStatus,
      workload_percentage: wPct,
      active_tasks_count: evalStats ? evalStats.inProgressTasks + evalStats.yetToStartTasks : 0,
      overdue_tasks_count: evalStats ? evalStats.overdueTasks : 0,
      active_projects_count: evalStats?.project_history ? evalStats.project_history.length : 0,
      designation: e['Current Designation'] || e['Role'] || 'Employee',
    };
  });

  // Convert to array of Department items
  const departments = Object.values(deptStats).map((d: any) => {
    // calculate average utilization
    let avgUtil = 0;
    if (d.totalEmployees > 0) {
      // aggregate employee workloads
      let totalW = 0;
      employees.forEach((e: any) => {
        if (e.department_name === d.name) {
          totalW += e.workload_percentage;
        }
      });
      avgUtil = Math.round(totalW / d.totalEmployees);
    }

    // calculate total active projects in this dept
    const deptProjects = new Set();
    d.employees.forEach((emp: any) => {
       const empStats = stats[emp.name];
       if (empStats && empStats.project_history) {
         empStats.project_history.forEach(p => deptProjects.add(p.name));
       }
    });

    return {
      id: d.name,
      name: d.name,
      code: d.name.substring(0, 3).toUpperCase(),
      employee_count: d.totalEmployees,
      status: 'active',
      head: null,
      active_project_count: deptProjects.size,
      utilization: avgUtil
    };
  });

  // Since we also want any empty departments from the excel that have no tasks:
  const excelDepts = new Set((empRes?.employees || []).map((e: any) => e['Department'] || 'Unassigned'));
  excelDepts.forEach((dName: any) => {
    if (!departments.find(d => d.name === dName)) {
      const empsInDept = employees.filter((e: any) => e.department_name === dName);
      departments.push({
        id: dName,
        name: dName,
        code: dName.substring(0, 3).toUpperCase(),
        employee_count: empsInDept.length,
        status: 'active',
        head: null,
        active_project_count: 0,
        utilization: 0
      });
    }
  });

  return {
    employees,
    departments,
    isLoading: loadingEmps || loadingEval
  };
}
