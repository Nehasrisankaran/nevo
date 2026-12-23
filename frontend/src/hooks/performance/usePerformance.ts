import { useQuery } from '@tanstack/react-query';
import { performanceApi } from '../../services/api';
import type { PerformanceReportContext, OrganizationPerformanceContext } from '../../types/performance';

interface PerformanceParams {
  start_date: string;
  end_date: string;
  report_id?: number;
}

export function useMyPerformance(params: PerformanceParams) {
  return useQuery<PerformanceReportContext>({
    queryKey: ['performance', 'me', params],
    queryFn: async () => {
      const { data } = await performanceApi.me(params);
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useEmployeePerformance(employeeId: number, params: PerformanceParams) {
  return useQuery<PerformanceReportContext>({
    queryKey: ['performance', 'employee', employeeId, params],
    queryFn: async () => {
      const { data } = await performanceApi.employee(employeeId, params);
      return data;
    },
    enabled: !!employeeId,
    staleTime: 5 * 60 * 1000,
  });
}

export function useOrganizationPerformance() {
  return useQuery<OrganizationPerformanceContext>({
    queryKey: ['performance', 'organization'],
    queryFn: async () => {
      const { data } = await performanceApi.organization();
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });
}
