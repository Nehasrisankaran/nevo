import { useQuery } from '@tanstack/react-query';
import { accessApi } from '../services/api';
import { useAuthStore } from '../stores/authStore';

// Safe default permissions so navigation never vanishes during initial query load
const DEFAULT_ROLE_PERMISSIONS: Record<string, Record<string, string[]>> = {
  employee: {
    dashboard: ['view'],
    my_work: ['view', 'edit'],
    projects: ['view', 'edit'],
    attendance: ['view', 'edit'],
    calendar: ['view'],
    team: ['view'],
    departments: ['view'],
    employees: ['view', 'edit'],
    project_manager: ['view', 'edit'],
    settings: ['view'],
    performance_me: ['view'],
  },
  intern: {
    dashboard: ['view'],
    my_work: ['view', 'edit'],
    projects: ['view', 'edit'],
    attendance: ['view', 'edit'],
    calendar: ['view'],
    team: ['view'],
    departments: ['view'],
    settings: ['view'],
    performance_me: ['view'],
  },
  manager: {
    dashboard: ['view'],
    my_work: ['view', 'edit'],
    projects: ['view', 'edit'],
    attendance: ['view', 'edit'],
    project_manager: ['view', 'edit'],
    calendar: ['view', 'edit'],
    team: ['view', 'edit', 'delete'],
    departments: ['view', 'edit'],
    employees: ['view', 'edit'],
    settings: ['view', 'edit'],
    performance_me: ['view'],
  },
  team_lead: {
    dashboard: ['view'],
    my_work: ['view', 'edit'],
    projects: ['view', 'edit'],
    attendance: ['view', 'edit'],
    project_manager: ['view', 'edit'],
    calendar: ['view'],
    team: ['view', 'edit', 'delete'],
    departments: ['view'],
    employees: ['view', 'edit'],
    settings: ['view', 'edit'],
    performance_me: ['view'],
  },
  hr: {
    dashboard: ['view'],
    my_work: ['view', 'edit'],
    projects: ['view', 'edit'],
    attendance: ['view', 'edit'],
    project_manager: ['view', 'edit'],
    calendar: ['view', 'edit'],
    team: ['view', 'edit', 'delete'],
    departments: ['view', 'edit'],
    employees: ['view', 'edit'],
    settings: ['view', 'edit'],
    performance_me: ['view'],
  },
  qa: {
    dashboard: ['view'],
    my_work: ['view', 'edit'],
    projects: ['view', 'edit'],
    attendance: ['view', 'edit'],
    bugs: ['view', 'edit'],
    calendar: ['view'],
    team: ['view'],
    departments: ['view'],
    settings: ['view'],
    performance_me: ['view'],
  },
};

export function usePermissions() {
  const { user, orgId: storeOrgId } = useAuthStore();
  const orgId = user?.organization_id || storeOrgId;

  const { data: policies = [], isLoading } = useQuery({
    queryKey: ['access-policies', orgId],
    queryFn: async () => {
      if (!orgId) return [];
      try {
        const res = await accessApi.getPolicies(orgId);
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    enabled: !!orgId,
    staleTime: 5 * 60 * 1000, // 5 minutes cache
  });

  const canAccess = (moduleName: string, action: 'view' | 'edit' | 'delete') => {
    if (!user) return false;
    if (user.role === 'super_admin' || user.role === 'admin') {
      return true;
    }

    // Dual Role Support: bhavyasri@fanamdigital.com is both Project Manager and HR
    const isDualPmHr = (user.email || '').toLowerCase().includes('bhavyasri');

    // 1. Check Global Module Switch
    const modulePolicy = policies.find((p: any) => p.target_type === 'module' && p.target_id === moduleName);
    if (modulePolicy && modulePolicy.rules?.is_active === false) {
      return false; // Globally disabled
    }

    // 2. Check User Override
    const userPolicy = policies.find((p: any) => p.target_type === 'user' && String(p.target_id) === String(user.id));
    if (userPolicy && userPolicy.rules && userPolicy.rules[moduleName] !== undefined) {
      const rules = userPolicy.rules[moduleName];
      if (rules.includes('DENY')) return false;
      return rules.includes(action);
    }

    // 'My Work' tab is available to all logged-in users by default unless denied by override
    if (moduleName === 'my_work') {
      return true;
    }

    // 3. Check Role Policy from Backend (if dual PM & HR, check manager policy as well)
    const rolePolicy = policies.find((p: any) => p.target_type === 'role' && (p.target_id === user.role || (isDualPmHr && (p.target_id === 'manager' || p.target_id === 'hr'))));
    if (rolePolicy && rolePolicy.rules && rolePolicy.rules[moduleName]) {
      return rolePolicy.rules[moduleName].includes(action);
    }

    // 4. Default Safe Fallback per role (if dual PM & HR, merge both manager and hr permissions)
    if (isDualPmHr) {
      const managerRules = DEFAULT_ROLE_PERMISSIONS['manager']?.[moduleName];
      const hrRules = DEFAULT_ROLE_PERMISSIONS['hr']?.[moduleName];
      if ((managerRules && managerRules.includes(action)) || (hrRules && hrRules.includes(action))) {
        return true;
      }
    }

    const defaultRoleRules = DEFAULT_ROLE_PERMISSIONS[user.role];
    if (defaultRoleRules && defaultRoleRules[moduleName]) {
      return defaultRoleRules[moduleName].includes(action);
    }

    return false;
  };

  return { canAccess, isLoading };
}
