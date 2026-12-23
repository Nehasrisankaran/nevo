import { Navigate } from 'react-router-dom';
import { PageShell } from '../../components/ui';
import { DeliveryAnalyticsView } from '../../components/dashboard';
import { useAuthStore } from '../../stores/authStore';

const ALLOWED_ROLES = ['admin', 'super_admin', 'manager', 'hr', 'department_head', 'ceo'];

export default function AnalyticsPage() {
  const { user } = useAuthStore();
  const role = user?.role?.toLowerCase()?.trim();

  // If role is loaded and not authorized (e.g. employee), redirect to dashboard
  if (role && !ALLOWED_ROLES.includes(role)) {
    return <Navigate to="/" replace />;
  }

  return (
    <PageShell className="space-y-8 font-sans">
      <DeliveryAnalyticsView />
    </PageShell>
  );
}

